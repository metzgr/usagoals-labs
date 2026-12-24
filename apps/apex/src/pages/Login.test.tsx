import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, describe, expect, it, vi } from "vitest";

import { requestSignInCode, verifySignInCode } from "@/api/client";
import { loginDestination, loginPath } from "@/auth/navigation";
import Login from "@/pages/Login";

vi.mock("@/api/client", () => ({
  requestSignInCode: vi.fn(),
  verifySignInCode: vi.fn(),
}));

const next = "/extraction/1625?view=text#objective-1.1";
const replace = vi.fn();
let page: ReactTestRenderer;

function renderLogin() {
  vi.stubGlobal("window", { location: { replace } });
  act(() => {
    page = create(<Login next={next} />);
  });
}

function input() {
  return page.root.findByType("input");
}

async function submit(value: string) {
  act(() => input().props.onChange({ target: { value } }));
  await act(async () => {
    await page.root.findByType("form").props.onSubmit({ preventDefault: vi.fn() });
  });
}

async function click(label: string) {
  const button = page.root.findAllByType("button").find((node) => node.children.includes(label));
  expect(button).toBeDefined();
  await act(async () => {
    await button!.props.onClick({ preventDefault: vi.fn() });
  });
}

describe("email sign-in", () => {
  afterEach(() => {
    page.unmount();
    vi.unstubAllGlobals();
    vi.resetAllMocks();
  });

  it("requires a .gov address and keeps leading zeros when verifying a code", async () => {
    renderLogin();
    expect(page.root.findByProps({ id: "sign-in-instructions" }).children.join("")).toContain("work email");
    expect(page.root.findAllByType("button")).toHaveLength(1);
    expect(input().props.autoComplete).toBe("email");
    await submit("alex@agency.gov.example");
    expect(requestSignInCode).not.toHaveBeenCalled();
    expect(page.root.findByProps({ role: "alert" }).children.join("")).toContain(".gov");

    await submit("Alex@Agency.GOV ");
    expect(requestSignInCode).toHaveBeenCalledWith("alex@agency.gov");
    expect(page.root.findAllByType("a")).toHaveLength(0);
    expect(input().props.autoComplete).toBe("one-time-code");
    await submit("123abc");
    await submit("01234");
    await submit("01234567890");
    expect(verifySignInCode).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();

    await submit(" 012345 ");
    expect(verifySignInCode).toHaveBeenCalledWith("alex@agency.gov", "012345");
    expect(replace).toHaveBeenCalledWith(next);
  });

  it("fills the local demo address without sending or verifying a code automatically", async () => {
    vi.stubGlobal("document", {
      querySelector: (selector: string) =>
        selector === 'meta[name="labs-local-inbox"]' ? { content: "admin@example.gov" } : null,
    });
    renderLogin();
    expect(page.root.findByProps({ id: "sign-in-instructions" }).children.join("")).toContain("local test inbox");
    expect(page.root.findAllByType("a")).toHaveLength(0);
    await click("Use demo administrator");
    expect(input().props.value).toBe("admin@example.gov");
    expect(requestSignInCode).not.toHaveBeenCalled();
    expect(verifySignInCode).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
    await submit(input().props.value);
    expect(requestSignInCode).toHaveBeenCalledWith("admin@example.gov");
    expect(input().props.autoComplete).toBe("one-time-code");
    const inbox = page.root.findByType("a");
    expect(inbox.children).toContain("Open test inbox");
    expect(inbox.props).toMatchObject({
      href: "http://127.0.0.1:54324",
      target: "_blank",
      rel: "noreferrer",
    });
  });

  it("handles expired codes, resends, throttling and changing email", async () => {
    renderLogin();
    await submit("alex@agency.gov");
    vi.mocked(verifySignInCode).mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 400, data: { error: "private server detail" } },
    });
    await submit("0123456789");
    expect(verifySignInCode).toHaveBeenCalledWith("alex@agency.gov", "0123456789");
    const message = page.root.findByProps({ role: "alert" }).children.join("");
    expect(message).toContain("expired");
    expect(message).not.toContain("private server detail");
    expect(replace).not.toHaveBeenCalled();

    vi.mocked(requestSignInCode).mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 429 },
    });
    await click("Resend code");
    expect(page.root.findByProps({ role: "alert" }).children.join("")).toContain("wait");
    await click("Resend code");
    expect(requestSignInCode).toHaveBeenCalledTimes(3);
    expect(input().props.value).toBe("");
    expect(page.root.findByProps({ role: "status" }).children.join("")).toContain("New code");
    await click("Change email");
    expect(input().props.value).toBe("alex@agency.gov");
    await submit("alex@other.gov");
    expect(requestSignInCode).toHaveBeenLastCalledWith("alex@other.gov");
  });

  it("keeps the email step available on a send error", async () => {
    renderLogin();
    vi.mocked(requestSignInCode).mockRejectedValueOnce({ response: { status: 503 } });
    await submit("alex@agency.gov");
    expect(page.root.findByProps({ role: "alert" }).children.join("")).toContain("unavailable");
    expect(input().props.value).toBe("alex@agency.gov");
    expect(page.root.findByType("button").props.disabled).toBe(false);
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
    "//external.example", "https://external.example", "/\\external.example",
    "/%2Fexternal.example", "/explore/..//external.example",
    "/login?next=/login", "/api/auth/logout", "/explore/%2e%2e/api/auth/me",
  ])("rejects unsafe or non-page destinations (%s)", (target) => {
    expect(loginDestination({ search: "?next=" + encodeURIComponent(target), hash: "" })).toBe("/");
  });
});
