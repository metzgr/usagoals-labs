import axios from "axios";
import { LogIn, Mail, ShieldCheck } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";

import { requestSignInCode, verifySignInCode } from "@/api/client";
import { userSafeRequestMessage } from "@/api/request-resilience";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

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
  const local =
    typeof document !== "undefined" && document.querySelector('meta[name="labs-local-inbox"]') !== null;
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
    <div className="flex min-h-[calc(100vh-1.5rem)] items-center justify-center bg-muted/30 px-6 py-12">
      <section className="w-full min-w-0 max-w-md border border-border bg-background p-8 shadow-sm">
        <div className="mb-6 flex size-12 items-center justify-center rounded-full bg-foreground text-background">
          <ShieldCheck className="size-6" aria-hidden="true" />
        </div>
        <p className="font-manuka text-4xl font-bold uppercase leading-[0.82] tracking-[-0.0075em] text-foreground">
          USA Goals
        </p>
        <h1 className="mt-2 font-cond text-3xl font-semibold text-foreground">
          {sent ? "Check your email" : "Sign in"}
        </h1>
        <p id="sign-in-instructions" className="mt-3 break-words text-sm leading-6 text-muted-foreground">
          {sent
            ? <>Enter the code we sent to <strong>{email}</strong>.</>
            : local
              ? "Try a fictional address like reader@example.gov. Codes stay in the local test inbox."
              : "Use your .gov work email to receive a one-time sign-in code."}
        </p>
        {local && sent && (
          <a
            className="mt-2 inline-block text-sm font-medium underline underline-offset-4"
            href="http://127.0.0.1:54324"
            target="_blank"
            rel="noreferrer"
          >
            Open test inbox
          </a>
        )}

        <form className="mt-5" onSubmit={(event) => submit(event, sent)}>
          <label className="text-sm font-medium" htmlFor="sign-in-input">
            {sent ? "Verification code" : "Work email"}
          </label>
          <Input
            key={sent ? "token" : "email"}
            ref={input}
            id="sign-in-input"
            className="mt-2 text-base"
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

          <Button type="submit" disabled={!!pending} className="mt-5 w-full gap-2">
            {sent ? <LogIn className="size-4" aria-hidden /> : <Mail className="size-4" aria-hidden />}
            {sent
              ? pending === "verify" ? "Signing in…" : "Sign in"
              : pending === "send" ? "Sending…" : "Send code"}
          </Button>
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
    </div>
  );
}
