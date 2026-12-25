import axios from "axios";
import { ArrowLeft, ArrowUpRight, Check, Eye, EyeOff, Mail } from "lucide-react";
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

const USA_MAP = new URL("../assets/usa-map.png", import.meta.url).href;
const LINK =
  "h-auto min-h-6 px-0 py-0 underline decoration-muted-foreground/60 hover:decoration-current";
const FIELD = "bg-transparent text-sm transition-colors hover:border-ring focus:border-ring";
const FILLED_FIELD = "border-ring";

type Mode = "login" | "register" | "reset";
type Action = "login" | "demo" | "send" | "verify";

const HEADINGS: Record<Mode, string> = {
  login: "Labs",
  register: "Create an account",
  reset: "Reset your password",
};

function signInError(error: unknown, action: Action): string {
  const status = axios.isAxiosError(error) ? error.response?.status : undefined;
  if (status === 429) return "Please wait a minute before trying again.";
  if (action === "demo")
    return "The administrator account is unavailable. Check that local authentication is running.";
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

export default function Login({ next, readerLogin }: { next: string; readerLogin?: boolean }) {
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
  const localAdminLogin = login && !!demoEmail && !readerLogin;
  const showInstructions = !login || !demoEmail;
  const address = email.trim().toLowerCase();
  const primary = login
    ? "Log in"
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
        setError("This address is reserved for the local team administrator.");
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
    if (login) void authenticate(localAdminLogin ? "demo" : "login");
    else void authenticate(sent ? "verify" : "send");
  }

  return (
    <div className="grid h-[calc(100dvh-1.5rem)] grid-cols-1 grid-rows-[minmax(min-content,1fr)_minmax(2.25rem,clamp(6rem,calc(70dvh-26rem),22rem))] md:grid-cols-2 md:grid-rows-[auto]">
      <section
        data-login-form-panel=""
        className="login-form-panel relative flex min-w-0 flex-col items-center px-6 before:flex-1 after:flex-1 sm:px-10"
      >
        <span role="img" aria-label="USA" className="login-logo absolute left-6 top-6 bg-foreground" />
        <form
          className="w-full max-w-sm flex-none [container-type:inline-size]"
          aria-describedby={showInstructions ? "sign-in-instructions" : undefined}
          noValidate={localAdminLogin}
          onSubmit={submit}
          onChange={clearFeedback}
          method="post"
        >
          <header className={login ? "text-center" : undefined}>
            <p className="login-wordmark font-manuka font-bold uppercase leading-[0.82] tracking-[-0.0075em]">
              USA Goals
            </p>
            <h1
              className={cn(
                "login-title font-cond font-semibold",
                login && "relative mx-auto w-fit",
              )}
            >
              {login && (
                <img
                  src="/artwork/wildlife_eagle_small_i01.png"
                  alt=""
                  width={320}
                  height={252}
                  className="absolute right-full top-1/2 mr-2 h-[1em] w-auto max-w-none -translate-y-1/2"
                />
              )}
              {HEADINGS[mode]}
            </h1>
          </header>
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

          <div className="login-section space-y-4">
            {!sent ? (
              <div>
                <label className="block text-sm font-medium" htmlFor="email">
                  Email
                </label>
                <div className="relative mt-1">
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    placeholder={demoEmail ? "you@example.gov" : "you@agency.gov"}
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    required={!localAdminLogin}
                    readOnly={!!pending}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className={cn(FIELD, "pr-11", email && FILLED_FIELD)}
                  />
                  <Mail
                    className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-taupe-500"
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
                  className={cn(FIELD, "mt-1", token && FILLED_FIELD)}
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
                <div className="group/field relative mt-1">
                  <Input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    className={cn(
                      FIELD,
                      "pr-11 group-hover/field:border-ring group-focus-within/field:border-ring",
                      password && FILLED_FIELD,
                    )}
                    autoComplete={login ? "current-password" : "new-password"}
                    placeholder={login ? "Enter your password" : "At least 8 characters"}
                    required={!localAdminLogin}
                    readOnly={!!pending}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    className="group absolute right-0 top-0 h-full w-11 p-0 text-taupe-500 hover:bg-transparent hover:text-foreground focus-visible:ring-0 focus-visible:ring-offset-0"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    <span className="grid size-8 place-items-center rounded-sm group-focus-visible:ring-2 group-focus-visible:ring-ring">
                      {showPassword ? (
                        <Eye className="size-[18px]" aria-hidden />
                      ) : (
                        <EyeOff className="size-[18px]" aria-hidden />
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
                <span className="relative grid size-4 shrink-0 place-items-center">
                  <input
                    type="checkbox"
                    className={cn(
                      "size-4 cursor-pointer appearance-none rounded-sm border ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 forced-colors:appearance-auto",
                      remember
                        ? "border-primary bg-primary group-hover:bg-primary/90"
                        : "border-taupe-400 bg-transparent group-hover:border-ring group-hover:bg-accent",
                    )}
                    checked={remember}
                    disabled={!!pending}
                    onChange={(event) => setRemember(event.target.checked)}
                  />
                  {remember && (
                    <Check
                      aria-hidden
                      strokeWidth={3}
                      className="pointer-events-none absolute size-3 text-primary-foreground forced-colors:hidden"
                    />
                  )}
                </span>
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

          <Button
            type="submit"
            disabled={!!pending}
            className="login-section w-full text-[15px]"
          >
            {pending === "login" || pending === "demo"
              ? "Logging in…"
              : pending === "verify"
                ? "Verifying…"
                : pending === "send" && !sent
                  ? "Sending…"
                  : primary}
          </Button>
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
          <div className="login-section flex flex-wrap items-center justify-center gap-x-1 text-sm text-muted-foreground">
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
      <VisualPanel data-login-art="" className="rounded-none" aria-hidden="true">
        <img
          src={USA_MAP}
          alt=""
          width={1605}
          height={1263}
          className="absolute inset-0 m-auto h-4/5 w-4/5 object-contain"
        />
      </VisualPanel>
    </div>
  );
}
