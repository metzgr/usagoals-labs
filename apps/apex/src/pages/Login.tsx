import axios from "axios";
import { ArrowLeft, ArrowUpRight, Eye, EyeOff, Mail, UserRound } from "lucide-react";
import { useState, type FormEvent } from "react";

import {
  requestSignInCode,
  signInWithDummyAccount,
  signInWithPassword,
  verifySignInCode,
} from "@/api/client";
import { userSafeRequestMessage } from "@/api/request-resilience";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { VisualPanel } from "@/components/ui/visual-panel";
import { cn } from "@/lib/utils";

const USA_LOGO = "/usa-logo.svg";
const USA_MAP = new URL("../assets/usa-map.png", import.meta.url).href;
const LINK =
  "h-auto min-h-6 px-0 py-0 underline decoration-muted-foreground/60 hover:decoration-current";
const FIELD = "h-11 border-taupe-400 bg-transparent text-sm transition-colors hover:bg-card focus:bg-card";

type Mode = "login" | "register" | "reset";
type Action = "login" | "demo" | "send" | "verify";

const HEADINGS: Record<Mode, string> = {
  login: "Login",
  register: "Create an account",
  reset: "Reset your password",
};

function signInError(error: unknown, action: Action): string {
  const status = axios.isAxiosError(error) ? error.response?.status : undefined;
  if (status === 429) return "Please wait a minute before trying again.";
  if (action === "demo")
    return "The dummy account is unavailable. Check that local authentication is running.";
  if (status === 403) return "Use a valid .gov email address.";
  if (action === "verify" && status === 422) {
    return "Choose a different password and request a new code.";
  }
  if (action === "verify" && (status === 400 || status === 401)) {
    return "That code is incorrect or has expired. Try again or request a new code.";
  }
  if (action === "login" && (status === 400 || status === 401)) {
    return "The email or password is incorrect. Try again or reset your password.";
  }
  return userSafeRequestMessage(
    error,
    action === "send"
      ? "We couldn’t send a code. Please try again."
      : "We couldn’t log you in. Please try again.",
  );
}

export default function Login({ next }: { next: string }) {
  const demoEmail =
    typeof document === "undefined"
      ? undefined
      : document.querySelector<HTMLMetaElement>('meta[name="labs-local-inbox"]')?.content;
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [token, setToken] = useState("");
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState<Action | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const login = mode === "login";
  const register = mode === "register";
  const showInstructions = !login || !demoEmail;
  const address = email.trim().toLowerCase();
  const primary = login
    ? HEADINGS.login
    : !sent
      ? "Send code"
      : register
        ? "Create account"
        : "Reset password";

  function clearFeedback() {
    setError("");
    setNotice("");
  }

  function switchMode(target: Mode) {
    clearFeedback();
    setMode(target);
    setSent(false);
    setShowPassword(false);
    setPassword("");
    setToken("");
    setRemember(false);
  }

  async function authenticate(action: Action) {
    if (pending) return;
    clearFeedback();
    if (action !== "demo") {
      if (!/^[^@\s]+@[^@\s]+\.gov$/.test(address)) {
        setError("Enter an email address ending in .gov.");
        return;
      }
      if (address === demoEmail) {
        setError(
          "Choose “Use dummy account” on the login screen to open the team administrator account.",
        );
        return;
      }
    }
    if (action === "verify") {
      if (!/^\d{6,10}$/.test(token.trim())) {
        setError("Enter the 6 to 10 digits from your email.");
        return;
      }
      if ([...password].length < 8 || new TextEncoder().encode(password).length > 72) {
        setError("Use at least 8 characters and no more than 72 bytes for your password.");
        return;
      }
    }

    setPending(action);
    try {
      if (action === "demo") {
        await signInWithDummyAccount();
      } else if (action === "login") {
        await signInWithPassword(address, password, remember);
      } else if (action === "verify") {
        await verifySignInCode(address, token.trim(), password);
      } else {
        await requestSignInCode(address, register);
        setEmail(address);
        setToken("");
        if (sent) setNotice("New code requested. Use the most recent email.");
        setSent(true);
        setPending(null);
        return;
      }
      // Recheck the server session before rendering the original destination.
      window.location.replace(next);
    } catch (error) {
      setError(signInError(error, action));
      setPending(null);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void authenticate(login ? "login" : sent ? "verify" : "send");
  }

  return (
    <div className="grid min-h-[calc(100dvh-1.5rem)] grid-cols-1 grid-rows-[1fr_clamp(6rem,calc(70dvh-26rem),22rem)] md:grid-cols-2 md:grid-rows-1">
      <section
        data-login-form-panel=""
        className="login-form-panel relative grid min-w-0 grid-cols-1 px-6 sm:px-10"
      >
        {/* Crop the SVG's vertical padding so the letters align with the art panel. */}
        <span
          role="img"
          aria-label="USA"
          className="absolute left-4 top-4 h-[1.125rem] w-12 bg-taupe-950"
          style={{ mask: `url(${USA_LOGO}) center / cover no-repeat` }}
        />
        <form
          className="row-start-2 w-full max-w-sm place-self-center"
          aria-describedby={showInstructions ? "sign-in-instructions" : undefined}
          onSubmit={submit}
          onChange={clearFeedback}
          method="post"
        >
          <img
            src={USA_LOGO}
            alt=""
            width={64}
            height={32}
            className="mb-4 h-[min(16vw,3.625rem)] w-auto md:h-[clamp(3.625rem,5.4vw,4.75rem)] [@media(max-height:700px)]:mb-1 [@media(max-height:32rem)]:h-10"
          />
          <h1 className="font-cond text-3xl font-semibold [@media(max-height:32rem)]:text-2xl/7">
            {HEADINGS[mode]}
          </h1>
          {showInstructions && (
            <p
              id="sign-in-instructions"
              className="mt-1 break-words text-[15px] leading-5 text-muted-foreground"
            >
              {sent ? (
                <>
                  {register ? "Enter the code sent to " : "If an account exists, we sent a code to "}
                  <strong className="font-medium text-foreground">{address}</strong>.
                </>
              ) : login ? (
                "Use your .gov work email and password."
              ) : (
                <>
                  {demoEmail ? "Enter a fictional .gov email." : "Enter your .gov work email."}{" "}
                  {register
                    ? "We’ll send a code to verify your address."
                    : "We’ll send a code to reset your password."}
                </>
              )}
            </p>
          )}

          <div className="mt-5 space-y-4 [@media(max-height:700px)]:mt-3 [@media(max-height:700px)]:space-y-3">
            {!sent ? (
              <div>
                <label className="block text-sm font-medium" htmlFor="email">
                  Email
                </label>
                <div className="relative mt-1.5">
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    placeholder={demoEmail ? "you@example.gov" : "you@agency.gov"}
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    required
                    readOnly={!!pending}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className={cn(FIELD, "pr-11", email && "bg-card")}
                  />
                  <Mail
                    className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden
                  />
                </div>
              </div>
            ) : (
              <div>
                <input type="hidden" name="email" autoComplete="username" value={address} />
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <label className="text-sm font-medium" htmlFor="code">
                    Verification code
                  </label>
                  {demoEmail && (
                    <a
                      className="inline-flex items-center gap-1 text-sm font-medium underline underline-offset-4"
                      href="http://127.0.0.1:54324"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open test inbox <ArrowUpRight className="size-3.5" aria-hidden />
                    </a>
                  )}
                </div>
                <Input
                  id="code"
                  name="token"
                  className={cn(FIELD, "mt-1.5", token && "bg-card")}
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  required
                  readOnly={!!pending}
                  value={token}
                  onChange={(event) => setToken(event.target.value)}
                />
              </div>
            )}

            {(login || sent) && (
              <div>
                <label className="block text-sm font-medium" htmlFor="password">
                  {login ? "Password" : "New password"}
                </label>
                <div className="group/password relative mt-1.5">
                  <Input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    className={cn(
                      FIELD,
                      "pr-11 group-hover/password:bg-card group-focus-within/password:bg-card",
                      password && "bg-card",
                    )}
                    autoComplete={login ? "current-password" : "new-password"}
                    placeholder={login ? "Enter your password" : "At least 8 characters"}
                    required
                    readOnly={!!pending}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    className="group absolute right-0 top-0 h-full w-11 p-0 text-muted-foreground hover:bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    <span className="grid size-8 place-items-center rounded-sm transition-colors group-hover:bg-accent group-focus-visible:ring-2 group-focus-visible:ring-ring">
                      {showPassword ? (
                        <EyeOff className="size-[18px]" aria-hidden />
                      ) : (
                        <Eye className="size-[18px]" aria-hidden />
                      )}
                    </span>
                  </Button>
                </div>
              </div>
            )}
          </div>

          {login && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-sm">
              <label className="group flex min-h-6 cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  className="size-4 cursor-pointer appearance-none rounded-[3px] border border-taupe-400 bg-transparent accent-primary transition-colors checked:appearance-auto group-hover:bg-card focus-visible:bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring forced-colors:appearance-auto"
                  checked={remember}
                  disabled={!!pending}
                  onChange={(event) => setRemember(event.target.checked)}
                />
                Remember me
              </label>
              <Button
                type="button"
                variant="link"
                className={LINK}
                disabled={!!pending}
                onClick={() => switchMode("reset")}
              >
                Forgot password?
              </Button>
            </div>
          )}
          {error && (
            <p role="alert" className="mt-3 text-sm text-red-900">
              {error}
            </p>
          )}
          {notice && (
            <p role="status" className="mt-3 text-sm">
              {notice}
            </p>
          )}

          <div className="mt-5 grid gap-2.5 [@media(max-height:700px)]:mt-3 md:[@media(max-height:32rem)]:flex">
            <Button type="submit" disabled={!!pending} className="h-11 w-full text-[15px]">
              {pending === "login"
                ? "Logging in…"
                : pending === "verify"
                  ? "Verifying…"
                  : pending === "send" && !sent
                    ? "Sending…"
                    : primary}
            </Button>
            {login && demoEmail && (
              <Button
                type="button"
                variant="outline"
                className="h-11 w-full gap-2 border-taupe-400 bg-transparent text-[15px] hover:bg-card focus-visible:bg-card"
                disabled={!!pending}
                onClick={() => authenticate("demo")}
              >
                <UserRound className="size-4" aria-hidden />
                {pending === "demo" ? "Opening account…" : "Use dummy account"}
              </Button>
            )}
          </div>
          {sent && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                variant="link"
                className={LINK}
                disabled={!!pending}
                onClick={() => switchMode(mode)}
              >
                Change email
              </Button>
              <Button
                type="button"
                variant="link"
                className={LINK}
                disabled={!!pending}
                onClick={() => authenticate("send")}
              >
                {pending === "send" ? "Sending…" : "Resend code"}
              </Button>
            </div>
          )}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-x-1 text-sm text-muted-foreground [@media(max-height:700px)]:mt-3">
            {login && "New to USA Goals?"}
            <Button
              type="button"
              variant="link"
              className={LINK}
              disabled={!!pending}
              onClick={() => switchMode(login ? "register" : "login")}
            >
              {login ? (
                "Create an account"
              ) : (
                <>
                  <ArrowLeft className="mr-1.5 size-3.5" aria-hidden />
                  Back to login
                </>
              )}
            </Button>
          </div>
        </form>
      </section>
      <div data-login-art="" className="flex min-h-0 p-4" aria-hidden="true">
        <VisualPanel>
          <img
            src={USA_MAP}
            alt=""
            width={1605}
            height={1263}
            className="absolute inset-0 m-auto h-4/5 w-4/5 object-contain"
          />
        </VisualPanel>
      </div>
    </div>
  );
}
