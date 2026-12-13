"""The SAM template must stay parseable and keep every API route wired."""

from __future__ import annotations

from pathlib import Path

import yaml

TEMPLATE = Path(__file__).resolve().parents[1] / "template.yaml"

EXPECTED_ROUTES = {
    ("/donations", "GET"),
    ("/donations", "POST"),
    ("/donations/upload-url", "POST"),
    ("/donations/{donationId}/confirm-upload", "POST"),
    ("/donations/{donationId}/images", "GET"),
    ("/donations/{donationId}", "GET"),
    ("/donations/{donationId}", "PATCH"),
    ("/collection-centers", "GET"),
    ("/shelters", "GET"),
    ("/shelters/me", "GET"),
    ("/shelters/{shelterId}", "GET"),
    ("/requests", "GET"),
    ("/requests", "POST"),
    ("/requests/{requestId}", "GET"),
    ("/requests/{requestId}/approve", "POST"),
    ("/requests/{requestId}/receive", "POST"),
    ("/inventory", "GET"),
    ("/inventory/summary", "GET"),
    ("/tasks", "GET"),
    ("/tasks/{taskId}/claim", "POST"),
    ("/tasks/{taskId}", "PATCH"),
    ("/deliveries", "GET"),
    ("/deliveries/{deliveryId}", "GET"),
    ("/deliveries/{deliveryId}/confirm", "POST"),
    ("/volunteers", "GET"),
    ("/dashboard/summary", "GET"),
}


class PermissiveLoader(yaml.SafeLoader):
    """Read CloudFormation short tags (!Ref, !Sub, ...) as plain data."""


def _unknown(loader: PermissiveLoader, node: yaml.Node):
    if isinstance(node, yaml.ScalarNode):
        return loader.construct_scalar(node)
    if isinstance(node, yaml.SequenceNode):
        return loader.construct_sequence(node)
    return loader.construct_mapping(node)


PermissiveLoader.add_constructor(None, _unknown)


def load_template() -> dict:
    with TEMPLATE.open(encoding="utf-8") as handle:
        return yaml.load(handle, Loader=PermissiveLoader)


def test_template_parses_and_keeps_auth_on_by_default():
    template = load_template()

    api = template["Resources"]["Api"]["Properties"]
    assert api["StageName"] == "v1"
    assert api["Auth"]["DefaultAuthorizer"] == "CognitoAuthorizer"
    assert "ALLOW_DEV_AUTH" in template["Globals"]["Function"]["Environment"]["Variables"]


def test_every_route_is_wired_to_a_function():
    template = load_template()
    routes = set()

    for resource in template["Resources"].values():
        if resource["Type"] != "AWS::Serverless::Function":
            continue
        for event in resource.get("Properties", {}).get("Events", {}).values():
            properties = event["Properties"]
            routes.add((properties["Path"], properties["Method"]))

    assert routes == EXPECTED_ROUTES


def test_tables_cover_the_indexes_the_code_queries():
    template = load_template()
    indexes: set[str] = set()
    for resource in template["Resources"].values():
        if resource["Type"] != "AWS::DynamoDB::Table":
            continue
        for index in resource.get("Properties", {}).get("GlobalSecondaryIndexes", []):
            indexes.add(index["IndexName"])

    assert {
        "donorId-createdAt-index",
        "shelterId-createdAt-index",
        "shelterId-index",
        "volunteerId-index",
    } <= indexes


def test_cors_preflight_skips_the_authorizer():
    """A browser preflight has no token, so it must not require one."""

    api = load_template()["Resources"]["Api"]["Properties"]

    assert api["Auth"]["DefaultAuthorizer"] == "CognitoAuthorizer"
    assert api["Auth"]["AddDefaultAuthorizerToCorsPreflight"] is False


def test_api_has_throttling():
    api = load_template()["Resources"]["Api"]["Properties"]
    settings = api["MethodSettings"][0]

    assert settings["ResourcePath"] == "/*"
    assert settings["ThrottlingRateLimit"] > 0
    assert settings["ThrottlingBurstLimit"] > 0


def test_lambda_logs_have_retention():
    template = load_template()
    groups = [
        resource
        for resource in template["Resources"].values()
        if resource["Type"] == "AWS::Logs::LogGroup"
    ]
    functions = [
        resource
        for resource in template["Resources"].values()
        if resource["Type"] == "AWS::Serverless::Function"
    ]

    assert len(groups) == len(functions)
    assert all(group["Properties"]["RetentionInDays"] > 0 for group in groups)


def test_user_pool_client_hides_account_existence():
    client = load_template()["Resources"]["UserPoolClient"]["Properties"]

    assert client["PreventUserExistenceErrors"] == "ENABLED"
    assert client["GenerateSecret"] is False
    assert client["EnableTokenRevocation"] is True


def test_image_bucket_is_private_and_encrypted():
    properties = load_template()["Resources"]["ImagesBucket"]["Properties"]
    block = properties["PublicAccessBlockConfiguration"]

    assert block == {
        "BlockPublicAcls": True,
        "IgnorePublicAcls": True,
        "BlockPublicPolicy": True,
        "RestrictPublicBuckets": True,
    }
    encryption = properties["BucketEncryption"]["ServerSideEncryptionConfiguration"][0]
    assert encryption["ServerSideEncryptionByDefault"]["SSEAlgorithm"] == "AES256"
    assert properties["CorsConfiguration"]["CorsRules"][0]["AllowedMethods"] == ["PUT"]
    assert properties["OwnershipControls"]["Rules"][0]["ObjectOwnership"] == "BucketOwnerEnforced"


def test_image_bucket_cors_allows_only_the_signed_upload_headers():
    rules = load_template()["Resources"]["ImagesBucket"]["Properties"]["CorsConfiguration"]["CorsRules"][0]

    assert set(rules["AllowedHeaders"]) == {"Content-Type", "x-amz-server-side-encryption"}
    assert rules["ExposedHeaders"] == ["ETag"]


def test_upload_settings_reach_the_donations_function():
    properties = load_template()["Resources"]["DonationsFunction"]["Properties"]
    variables = properties["Environment"]["Variables"]

    # !Ref ImagesBucket loads as the plain logical id in the test loader.
    assert variables["IMAGES_BUCKET"] == "ImagesBucket"
    assert int(variables["UPLOAD_EXPIRY_SECONDS"]) <= 900
    assert int(variables["MAX_UPLOAD_BYTES"]) == 5 * 1024 * 1024


def test_api_base_url_output_ends_with_the_stage():
    outputs = load_template()["Outputs"]

    assert outputs["ApiBaseUrl"]["Value"].endswith("/v1")
    assert "ImagesBucketName" in outputs


def test_cognito_groups_cover_every_role():
    template = load_template()
    groups = {
        resource["Properties"]["GroupName"]
        for resource in template["Resources"].values()
        if resource["Type"] == "AWS::Cognito::UserPoolGroup"
    }

    assert groups == {"admin", "donor", "volunteer", "shelter"}


def test_image_bucket_denies_plain_http():
    policy = load_template()["Resources"]["ImagesBucketPolicy"]["Properties"]
    statement = policy["PolicyDocument"]["Statement"][0]

    assert statement["Effect"] == "Deny"
    assert statement["Condition"]["Bool"]["aws:SecureTransport"] is False


def test_donation_function_signs_only_for_the_upload_prefix():
    policies = load_template()["Resources"]["DonationsFunction"]["Properties"]["Policies"]
    statements = [
        statement
        for policy in policies
        if isinstance(policy, dict) and "Statement" in policy
        for statement in policy["Statement"]
    ]

    assert len(statements) == 1
    assert statements[0]["Resource"].endswith("/donations/*")
    assert sorted(statements[0]["Action"]) == ["s3:GetObject", "s3:PutObject"]


def test_functions_use_per_function_iam():
    template = load_template()

    for name, resource in template["Resources"].items():
        if resource["Type"] != "AWS::Serverless::Function":
            continue
        policies = resource["Properties"].get("Policies", [])
        assert policies, f"{name} has no IAM policy"
