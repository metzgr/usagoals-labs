import axios from "axios";
import { ArrowUpRight, LogIn, Mail, UserRound } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";

import { requestSignInCode, verifySignInCode } from "@/api/client";
import { userSafeRequestMessage } from "@/api/request-resilience";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { VisualPanel } from "@/components/ui/visual-panel";

const USA_MAP = new URL("../assets/usa-map.png", import.meta.url).href;
const EMAIL_ERROR = "Enter your work email address ending in .gov.";
const CODE_ERROR = "Enter the 6 to 10 digits from your email.";

function signInError(error: unknown, verifying: boolean): string {
  const status = axios.isAxiosError(error) ? error.response?.status : undefined;
  if (status === 429) return "Please wait a minute before trying again.";
  if (verifying && (status === 400 || status === 401)) {
    return "That code is incorrect or has expired. Try again or request a new code.";
  }
  if (status === 403) return "Use a .gov email address and try again from the sign-in page.";
  return userSafeRequestMessage(
    error,
    verifying
      ? "We couldn't verify your code. Please try again."
      : "We couldn't send your code. Check your email address and try again.",
  );
}

export default function Login({ next }: { next: string }) {
  const demoEmail = typeof document === "undefined"
    ? undefined
    : document.querySelector<HTMLMetaElement>('meta[name="labs-local-inbox"]')?.content;
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState<"send" | "verify" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const input = useRef<HTMLInputElement>(null);

  async function submit(event: FormEvent, verify: boolean) {
    event.preventDefault();
    if (pending) return;
    const address = email.trim().toLowerCase();
    const code = token.trim();
    setNotice("");
    if (!/^[^@\s]+@[^@\s]+\.gov$/.test(address) || (verify && !/^\d{6,10}$/.test(code))) {
      setError(verify ? CODE_ERROR : EMAIL_ERROR);
      input.current?.focus();
      return;
    }

    setError("");
    setPending(verify ? "verify" : "send");
    try {
      if (verify) {
        await verifySignInCode(address, code);
        // Let AuthProvider recheck the new session cookie before rendering the destination.
        window.location.replace(next);
        return;
      }
      await requestSignInCode(address);
      setEmail(address);
      setToken("");
      if (sent) {
        setNotice("New code sent. Use the most recent email.");
        input.current?.focus();
      }
      setSent(true);
    } catch (error) {
      setError(signInError(error, verify));
      input.current?.select();
    }
    setPending(null);
  }

  return (
    <div className="grid min-h-[calc(100dvh-1.5rem)] grid-cols-1 grid-rows-[1fr_clamp(8rem,calc(60dvh-13rem),22rem)] md:grid-cols-2 md:grid-rows-1">
      <section
        data-login-form-panel=""
        className="login-form-panel grid min-w-0 grid-cols-1 px-6 sm:px-10"
      >
        <div className="flex items-center gap-2 self-start font-cond text-xs font-semibold uppercase leading-3 tracking-wide text-muted-foreground min-[360px]:gap-4 sm:gap-5">
          <figure className="grid justify-items-center">
            <img src="/usa-logo.svg" alt="USA" width={64} height={32} />
            <figcaption>Current</figcaption>
          </figure>
          <span className="h-9 border-l" aria-hidden="true" />
          <figure className="grid justify-items-center">
            <img src="/icons/usa-logo-compact.svg" alt="USA" width={59} height={32} />
            <figcaption>Compact</figcaption>
          </figure>
          <span className="h-9 border-l" aria-hidden="true" />
          <figure className="grid justify-items-center">
            <img src="/icons/usa-logo-condensed.svg" alt="USA" width={54} height={32} />
            <figcaption>Condensed</figcaption>
          </figure>
        </div>
        <form className="w-full max-w-sm place-self-center" onSubmit={(event) => submit(event, sent)}>
          <p className="font-manuka text-[clamp(4rem,6vw,6rem)] font-bold uppercase leading-[0.82] tracking-[-0.0075em]">
            USA Goals
          </p>
          <h1 className="mt-8 font-cond text-3xl font-semibold [@media(max-height:639px)]:mt-3">
            {sent ? "Check your inbox" : "Sign in"}
          </h1>
          <p
            id="sign-in-instructions"
            className="mt-2 min-h-[44px] break-words text-[15px] leading-[22px] text-muted-foreground"
          >
            {sent ? (
              <>
                Enter the code we sent to
                <strong className="block font-medium text-foreground">{email}</strong>
              </>
            ) : demoEmail ? (
              "Use a fictional .gov address. We’ll send a code to the local test inbox."
            ) : (
              "Use your .gov work email to receive a one-time sign-in code."
            )}
          </p>

          <div className="mt-6 flex flex-wrap items-baseline justify-between gap-2 [@media(max-height:639px)]:mt-3">
            <label className="text-sm font-medium leading-5" htmlFor="sign-in-input">
              {sent ? "Verification code" : "Work email"}
            </label>
            {demoEmail && sent && (
              <a
                className="inline-flex items-center gap-1 text-sm font-medium leading-5 underline-offset-4 hover:underline"
                href="http://127.0.0.1:54324"
                target="_blank"
                rel="noreferrer"
              >
                Open test inbox
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </a>
            )}
          </div>
          <Input
            key={sent ? "token" : "email"}
            ref={input}
            id="sign-in-input"
            className="mt-2 text-base"
            placeholder={sent ? undefined : "you@agency.gov"}
            name={sent ? "token" : "email"}
            type={sent ? "text" : "email"}
            inputMode={sent ? "numeric" : "email"}
            autoComplete={sent ? "one-time-code" : "email"}
            autoCapitalize="none"
            spellCheck={false}
            autoFocus
            required
            readOnly={!!pending}
            value={sent ? token : email}
            onChange={(event) => {
              if (sent) setToken(event.target.value);
              else setEmail(event.target.value);
              setError("");
              setNotice("");
            }}
            aria-invalid={!!error}
            aria-describedby={error ? "sign-in-error" : "sign-in-instructions"}
          />
          {error && (
            <div
              id="sign-in-error"
              className="mt-4 border border-destructive/40 bg-destructive/5 p-3 text-sm text-red-900"
              role="alert"
            >
              {error}
            </div>
          )}
          {notice && <p className="mt-4 text-sm" role="status">{notice}</p>}

          <Button type="submit" disabled={!!pending} className="mt-4 w-full gap-2">
            {sent ? <LogIn className="size-4" aria-hidden /> : <Mail className="size-4" aria-hidden />}
            {sent
              ? pending === "verify" ? "Signing in…" : "Sign in"
              : pending === "send" ? "Sending…" : "Send code"}
          </Button>
          {demoEmail && !sent && (
            <Button
              type="button"
              variant="link"
              className="mt-3 w-full gap-2 text-muted-foreground"
              disabled={!!pending}
              onClick={() => {
                setEmail(demoEmail);
                setError("");
                input.current?.focus();
              }}
            >
              <UserRound className="size-4" aria-hidden="true" />
              Use demo administrator
            </Button>
          )}
          {sent && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                variant="link"
                className="px-0"
                disabled={!!pending}
                onClick={(event) => submit(event, false)}
              >
                {pending === "send" ? "Sending…" : "Resend code"}
              </Button>
              <Button
                type="button"
                variant="link"
                className="px-0"
                disabled={!!pending}
                onClick={() => {
                  setSent(false);
                  setToken("");
                  setNotice("");
                  setError("");
                }}
              >
                Change email
              </Button>
            </div>
          )}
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
