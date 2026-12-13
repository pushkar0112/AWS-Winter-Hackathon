import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  confirmResetPassword,
  confirmSignUp,
  fetchAuthSession,
  resetPassword,
  resendSignUpCode,
  signIn,
  signOut,
  signUp,
} from "aws-amplify/auth";

const { configureMock } = vi.hoisted(() => ({ configureMock: vi.fn() }));

vi.mock("aws-amplify", () => ({ Amplify: { configure: configureMock } }));
vi.mock("aws-amplify/auth", () => ({
  confirmResetPassword: vi.fn(),
  confirmSignUp: vi.fn(),
  fetchAuthSession: vi.fn(),
  resetPassword: vi.fn(),
  resendSignUpCode: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
  signUp: vi.fn(),
}));

import { AuthFlowError } from "@/lib/auth/errors";
import {
  confirmEmail,
  confirmPasswordReset,
  readSession,
  registerAccount,
  requestPasswordReset,
  resendEmailCode,
  signInWithPassword,
  signOutUser,
} from "@/lib/auth/cognito";

const signInMock = vi.mocked(signIn);
const signUpMock = vi.mocked(signUp);
const confirmMock = vi.mocked(confirmSignUp);
const resendMock = vi.mocked(resendSignUpCode);
const resetMock = vi.mocked(resetPassword);
const confirmResetMock = vi.mocked(confirmResetPassword);
const signOutMock = vi.mocked(signOut);
const sessionMock = vi.mocked(fetchAuthSession);

const CLAIMS = {
  sub: "user-1",
  email: "maya@example.test",
  name: "Maya Chen",
  "cognito:groups": ["donor"],
  "custom:shelterId": "",
};

function sessionWith(payload: Record<string, unknown> = CLAIMS) {
  return {
    userSub: payload.sub,
    tokens: {
      idToken: { toString: () => "id-token", payload },
      accessToken: { toString: () => "access-token", payload: { sub: payload.sub } },
    },
  };
}

function authError(name: string): Error {
  const error = new Error(name);
  error.name = name;
  return error;
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_AWS_REGION", "us-east-1");
  vi.stubEnv("NEXT_PUBLIC_COGNITO_USER_POOL_ID", "us-east-1_TESTPOOL");
  vi.stubEnv("NEXT_PUBLIC_COGNITO_CLIENT_ID", "client123");
  vi.stubEnv("NEXT_PUBLIC_COGNITO_TOKEN_USE", "id");
  sessionMock.mockResolvedValue(sessionWith() as never);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("sign in", () => {
  it("signs in and returns the role from the token", async () => {
    signInMock.mockResolvedValue({
      isSignedIn: true,
      nextStep: { signInStep: "DONE" },
    } as never);

    const user = await signInWithPassword("maya@example.test", "Secret12345");

    expect(signInMock).toHaveBeenCalledWith({
      username: "maya@example.test",
      password: "Secret12345",
    });
    expect(user.role).toBe("donor");
    expect(user.name).toBe("Maya Chen");
    expect(user.email).toBe("maya@example.test");
  });

  it("returns a friendly message for a wrong password", async () => {
    signInMock.mockRejectedValue(authError("NotAuthorizedException"));

    const error = await signInWithPassword("maya@example.test", "wrong").catch(
      (cause: unknown) => cause,
    );

    expect(error).toBeInstanceOf(AuthFlowError);
    expect((error as AuthFlowError).message).toBe("Email or password is incorrect.");
  });

  it("uses the same message for an unknown email", async () => {
    signInMock.mockRejectedValue(authError("UserNotFoundException"));

    await expect(signInWithPassword("nobody@example.test", "x")).rejects.toThrow(
      "Email or password is incorrect.",
    );
  });

  it("asks the user to confirm the email first", async () => {
    signInMock.mockRejectedValue(authError("UserNotConfirmedException"));

    const error = await signInWithPassword("maya@example.test", "Secret12345").catch(
      (cause: unknown) => cause,
    );

    expect(error).toBeInstanceOf(AuthFlowError);
    expect((error as AuthFlowError).code).toBe("EMAIL_NOT_CONFIRMED");
    expect((error as AuthFlowError).message).toContain("Confirm your email");
  });

  it("handles the CONFIRM_SIGN_UP next step", async () => {
    signInMock.mockResolvedValue({
      isSignedIn: false,
      nextStep: { signInStep: "CONFIRM_SIGN_UP" },
    } as never);

    await expect(signInWithPassword("new@example.test", "Secret12345")).rejects.toMatchObject({
      code: "EMAIL_NOT_CONFIRMED",
    });
  });

  it("handles a session without a role", async () => {
    signInMock.mockResolvedValue({
      isSignedIn: true,
      nextStep: { signInStep: "DONE" },
    } as never);
    sessionMock.mockResolvedValue(
      sessionWith({ ...CLAIMS, "cognito:groups": [] }) as never,
    );

    const user = await signInWithPassword("maya@example.test", "Secret12345");

    expect(user.role).toBeNull();
  });
});

describe("registration and verification", () => {
  it("registers with the name, email and requested role", async () => {
    signUpMock.mockResolvedValue({
      isSignUpComplete: false,
      nextStep: { signUpStep: "CONFIRM_SIGN_UP" },
    } as never);

    const result = await registerAccount({
      name: "Maya Chen",
      email: "maya@example.test",
      password: "Secret12345",
      role: "volunteer",
    });

    expect(result).toEqual({ needsConfirmation: true, email: "maya@example.test" });
    expect(signUpMock).toHaveBeenCalledWith({
      username: "maya@example.test",
      password: "Secret12345",
      options: {
        userAttributes: {
          email: "maya@example.test",
          name: "Maya Chen",
          "custom:role": "volunteer",
        },
      },
    });
  });

  it("reports an existing account", async () => {
    signUpMock.mockRejectedValue(authError("UsernameExistsException"));

    await expect(
      registerAccount({
        name: "Maya Chen",
        email: "maya@example.test",
        password: "Secret12345",
        role: "donor",
      }),
    ).rejects.toThrow("An account with this email already exists. Sign in instead.");
  });

  it("confirms the email with the code", async () => {
    confirmMock.mockResolvedValue({ isSignUpComplete: true } as never);

    await confirmEmail("maya@example.test", " 123456 ");

    expect(confirmMock).toHaveBeenCalledWith({
      username: "maya@example.test",
      confirmationCode: "123456",
    });
  });

  it("reports a wrong verification code", async () => {
    confirmMock.mockRejectedValue(authError("CodeMismatchException"));

    await expect(confirmEmail("maya@example.test", "000000")).rejects.toThrow(
      "That code is not correct. Check the email and try again.",
    );
  });

  it("resends the verification code", async () => {
    resendMock.mockResolvedValue({ destination: "maya@example.test" } as never);

    await resendEmailCode("maya@example.test");

    expect(resendMock).toHaveBeenCalledWith({ username: "maya@example.test" });
  });
});

describe("session handling", () => {
  it("restores a session and returns the API token", async () => {
    const session = await readSession();

    expect(session.token).toBe("id-token");
    expect(session.user?.role).toBe("donor");
    expect(session.user?.id).toBe("user-1");
  });

  it("uses the access token when configured", async () => {
    vi.stubEnv("NEXT_PUBLIC_COGNITO_TOKEN_USE", "access");

    const session = await readSession();

    expect(session.token).toBe("access-token");
  });

  it("returns an empty session when there is no token", async () => {
    sessionMock.mockResolvedValue({} as never);

    const session = await readSession();

    expect(session).toEqual({ token: null, idToken: null, user: null });
  });

  it("treats an expired session as signed out", async () => {
    sessionMock.mockRejectedValue(authError("SessionExpiredException"));

    const session = await readSession();

    expect(session.token).toBeNull();
    expect(session.user).toBeNull();
  });

  it("treats a failed refresh as signed out", async () => {
    sessionMock.mockRejectedValue(authError("NetworkError"));

    expect((await readSession()).user).toBeNull();
  });
});

describe("password reset and sign out", () => {
  it("requests a reset code", async () => {
    resetMock.mockResolvedValue({
      isPasswordReset: false,
      nextStep: { resetPasswordStep: "CONFIRM_RESET_PASSWORD_WITH_CODE" },
    } as never);

    await requestPasswordReset("maya@example.test");

    expect(resetMock).toHaveBeenCalledWith({ username: "maya@example.test" });
  });

  it("confirms the new password", async () => {
    confirmResetMock.mockResolvedValue({ isPasswordReset: true } as never);

    await confirmPasswordReset("maya@example.test", "123456", "NewSecret123");

    expect(confirmResetMock).toHaveBeenCalledWith({
      username: "maya@example.test",
      confirmationCode: "123456",
      newPassword: "NewSecret123",
    });
  });

  it("signs out", async () => {
    signOutMock.mockResolvedValue(undefined as never);

    await signOutUser();

    expect(signOutMock).toHaveBeenCalled();
  });

  it("does not fail when sign out fails", async () => {
    signOutMock.mockRejectedValue(authError("NetworkError"));

    await expect(signOutUser()).resolves.toBeUndefined();
  });
});
