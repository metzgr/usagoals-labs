import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  requestSignInCode,
  signInWithDummyAccount,
  signInWithPassword,
  verifySignInCode,
} from "@/api/client";
import { loginDestination, loginPath } from "@/auth/navigation";
import Login from "@/pages/Login";

vi.mock("@/api/client", () => ({
  requestSignInCode: vi.fn(),
  signInWithDummyAccount: vi.fn(),
  signInWithPassword: vi.fn(),
  verifySignInCode: vi.fn(),
}));

const next = "/extraction/1625?view=text#objective-1.1";
const replace = vi.fn();
let page: ReactTestRenderer;

function renderLogin(local = false, readerLogin = false) {
  vi.stubGlobal("window", { location: { replace } });
  if (local) {
    vi.stubGlobal("document", {
      querySelector: (selector: string) =>
        selector === 'meta[name="labs-local-inbox"]' ? { content: "demo-admin@example.gov" } : null,
    });
  }
  act(() => {
    page = create(<Login next={next} readerLogin={readerLogin} />);
  });
}

function input(name: string) {
  return page.root.findAllByType("input").find((node) => node.props.name === name)!;
}

function fill(name: string, value: string) {
  act(() => input(name).props.onChange({ target: { value } }));
}

async function submit() {
  await act(async () => {
    page.root.findByType("form").props.onSubmit({ preventDefault: vi.fn() });
  });
}

function button(label: string) {
  return page.root
    .findAllByType("button")
    .find((node) => node.children.includes(label) || node.props["aria-label"] === label);
}

async function click(label: string) {
  await act(async () => {
    await button(label)!.props.onClick();
  });
}

function errorMessage() {
  return page.root.findByProps({ role: "alert" }).children.join("");
}

describe("account access", () => {
  afterEach(() => {
    page.unmount();
    vi.unstubAllGlobals();
    vi.resetAllMocks();
  });

  it("signs in with the exact password and an explicit persistence choice", async () => {
    renderLogin();
    expect(button("Use dummy account")).toBeUndefined();
    expect(page.root.findByType("form").props.noValidate).toBe(false);
    expect(input("email").props.autoComplete).toBe("username");
    expect(input("password").props.autoComplete).toBe("current-password");
    expect(input("password").props.type).toBe("password");
    const remember = page.root.findByProps({ type: "checkbox" });
    expect(remember.props.checked).toBe(false);
    act(() => remember.props.onChange({ target: { checked: true } }));
    fill("email", "Alex@Agency.GOV ");
    fill("password", " spaces count ");
    await click("Show password");
    expect(input("password").props.type).toBe("text");
    await click("Hide password");
    await submit();
    expect(signInWithPassword).toHaveBeenCalledWith("alex@agency.gov", " spaces count ", true);
    expect(signInWithDummyAccount).not.toHaveBeenCalled();
    expect(requestSignInCode).not.toHaveBeenCalled();
    expect(replace).toHaveBeenCalledWith(next);
  });

  it("opens Home for the sample account even when a saved page was requested", async () => {
    renderLogin(true);
    expect(button("Use dummy account")).toBeUndefined();
    expect(page.root.findByType("form").props.noValidate).toBe(true);
    await submit();
    expect(signInWithDummyAccount).toHaveBeenCalledWith();
    expect(signInWithPassword).not.toHaveBeenCalled();
    expect(requestSignInCode).not.toHaveBeenCalled();
    expect(replace).toHaveBeenCalledWith("/");
  });

  it.each([false, true])(
    "preserves the saved page for typed credentials (reader login: %s)",
    async (readerLogin) => {
      renderLogin(true, readerLogin);
      fill("email", "reader@example.gov");
      fill("password", "sample password");
      expect(page.root.findByType("form").props.noValidate).toBe(false);
      await submit();
      expect(signInWithPassword).toHaveBeenCalledWith("reader@example.gov", "sample password", false);
      expect(signInWithDummyAccount).not.toHaveBeenCalled();
      expect(replace).toHaveBeenCalledWith(next);
    },
  );

  it("stays signed out if local demo authentication is unavailable", async () => {
    renderLogin(true);
    vi.mocked(signInWithDummyAccount).mockRejectedValueOnce(new Error("provider details"));
    await submit();
    expect(errorMessage()).toContain("administrator account");
    expect(replace).not.toHaveBeenCalled();
    expect(button("Log in")!.props.disabled).toBe(false);
  });

  it("rejects non-government addresses and handles bad logins without exposing provider details", async () => {
    renderLogin();
    fill("email", "alex@agency.gov.example");
    fill("password", "sample password");
    await submit();
    expect(signInWithPassword).not.toHaveBeenCalled();
    expect(errorMessage()).toContain(".gov");
    fill("email", "alex@agency.gov");
    vi.mocked(signInWithPassword).mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 400, data: { error: "private server detail" } },
    });
    await submit();
    expect(errorMessage()).toContain("email or password");
    expect(errorMessage()).not.toContain("private server detail");
    expect(replace).not.toHaveBeenCalled();
  });

  it("verifies signup codes before setting the password and preserves leading zeroes", async () => {
    renderLogin(true);
    await click("Create an account");
    expect(page.root.findByType("form").props.noValidate).toBe(false);
    fill("email", "alex@example.gov");
    await submit();
    expect(requestSignInCode).toHaveBeenCalledWith("alex@example.gov", true);
    expect(input("password").props.autoComplete).toBe("new-password");
    expect(input("token").props.autoComplete).toBe("one-time-code");
    expect(page.root.findByType("a").props).toMatchObject({
      href: "http://127.0.0.1:54324",
      target: "_blank",
      rel: "noreferrer",
    });
    fill("token", "123abc");
    await submit();
    expect(errorMessage()).toContain("digits");
    fill("token", " 012345 ");
    fill("password", "short");
    await submit();
    expect(errorMessage()).toContain("8 characters");
    expect(verifySignInCode).not.toHaveBeenCalled();
    fill("password", "sample password");
    await submit();
    expect(verifySignInCode).toHaveBeenCalledWith("alex@example.gov", "012345", "sample password");
    expect(replace).toHaveBeenCalledWith(next);
  });

  it("requests recovery only for existing users, clears secrets and handles expired codes", async () => {
    renderLogin();
    fill("email", "alex@agency.gov");
    fill("password", "old password");
    await click("Forgot password?");
    await submit();
    expect(requestSignInCode).toHaveBeenCalledWith("alex@agency.gov", false);
    expect(input("password").props.value).toBe("");
    expect(page.root.findAllByType("a")).toHaveLength(0);
    fill("token", "0123456789");
    fill("password", "different password");
    vi.mocked(verifySignInCode).mockRejectedValueOnce({ isAxiosError: true, response: { status: 400 } });
    await submit();
    expect(errorMessage()).toContain("expired");
    vi.mocked(requestSignInCode).mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 429 },
    });
    await click("Resend code");
    expect(errorMessage()).toContain("wait");
    await click("Resend code");
    expect(page.root.findByProps({ role: "status" }).children.join("")).toContain("New code");
    expect(input("token").props.value).toBe("");
    expect(replace).not.toHaveBeenCalled();
    await click("Change email");
    expect(input("email").props.value).toBe("alex@agency.gov");
    fill("email", "alex@other.gov");
    await submit();
    expect(requestSignInCode).toHaveBeenLastCalledWith("alex@other.gov", false);
    expect(input("password").props.value).toBe("");
  });
});

describe("login destinations", () => {
  it("restores a fragment after a gateway redirect or a client-side expiration", () => {
    const location = new URL(next, "https://local.invalid");
    const serverRedirect = { search: "?next=%2Fextraction%2F1625%3Fview%3Dtext", hash: location.hash };
    expect(loginDestination(serverRedirect)).toBe(next);
    expect(loginDestination(new URL(loginPath(location), location))).toBe(next);
    expect(loginDestination({ search: "", hash: "" })).toBe("/");
  });

  it.each([
    "//external.example",
    "https://external.example",
    "/\\external.example",
    "/%2Fexternal.example",
    "/explore/..//external.example",
    "/login?next=/login",
    "/api/auth/logout",
    "/explore/%2e%2e/api/auth/me",
    "/apps",
    "/apps/usa-goals#comments",
    "/usa-goals",
  ])("rejects unsafe or non-page destinations (%s)", (target) => {
    expect(loginDestination({ search: "?next=" + encodeURIComponent(target), hash: "" })).toBe("/");
  });
});
