import { Button, buttonIcons } from "./Button.jsx";
import hero from "../assets/login/hero.webp";
import ledgerHero from "../assets/login/ledger-hero.png";
import logomark from "../assets/login/logomark.svg";
import ledgerMark from "../assets/login/ledger.svg";
import googleMark from "../assets/login/google.png";
import googleCut from "../assets/login/google-cut.svg";
import "./AuthCard.css";

/**
 * @param {{
 *   layout?: "card" | "split",
 *   mark?: "logo" | "ledger",
 *   google?: boolean,
 *   legal?: boolean,
 *   title: string,
 *   copy: string,
 *   error?: string | null,
 *   primary: string,
 *   onPrimary: () => void,
 *   primaryDisabled?: boolean,
 *   secondary?: string,
 *   onSecondary?: () => void,
 *   onSignOut?: () => void,
 *   choices?: { id: string, title: string, detail: string }[],
 *   onChoose?: (id: string) => void,
 *   version?: string,
 *   onUpdate?: () => void,
 * }} props
 */
export function AuthCard({
  layout = "card",
  mark = "logo",
  google = true,
  legal = true,
  title,
  copy,
  error,
  primary,
  onPrimary,
  primaryDisabled = false,
  secondary,
  onSecondary,
  onSignOut,
  choices,
  onChoose,
  version,
  onUpdate,
}) {
  if (layout === "split") {
    return (
      <div className="auth-split">
        <div className="auth-split-hero" aria-hidden="true">
          <div className="auth-split-hero-frame">
            <img className="auth-split-hero-img" src={mark === "ledger" ? ledgerHero : hero} alt="" fetchPriority="high" />
          </div>
        </div>
        <div className="auth-split-pane">
          <section className="auth-split-card">
            {version ? (
              <div className="auth-release">
                <p className="auth-version">v{version.replace(/^v/i, "")}</p>
                {onUpdate ? (
                  <span className="auth-update" role="status">
                    <Button variant="primary" icon={buttonIcons.sync} onClick={onUpdate}>Update</Button>
                  </span>
                ) : null}
              </div>
            ) : null}
            <div className="auth-mark">
              {mark === "ledger" ? (
                <img className="auth-mark-ledger" src={ledgerMark} alt="" width="48" height="48" />
              ) : (
                <span className="auth-mark-spin">
                  <span className="auth-mark-rot">
                    <img src={logomark} alt="" />
                  </span>
                </span>
              )}
            </div>
            <div className="auth-split-body">
              <div className="auth-split-copy">
                <h1>{title}</h1>
                <p>{copy}</p>
              </div>
              <div className="auth-split-actions">
                {error ? <p className="auth-error">{error}</p> : null}
                <div className="auth-split-buttons">
                  <button type="button" className="auth-google" onClick={onPrimary} disabled={primaryDisabled}>
                    {google ? <span className="auth-google-slot" aria-hidden="true" /> : null}
                    <span>{primary}</span>
                    {google ? (
                      <span className="auth-google-slot">
                        <GoogleIcon />
                      </span>
                    ) : null}
                  </button>
                  {secondary && onSecondary ? (
                    <Button className="auth-sim" onClick={onSecondary} disabled={primaryDisabled}>
                      {secondary}
                    </Button>
                  ) : null}
                </div>
                {legal ? (
                  <p className="auth-legal">
                    By signing in with Google, you agree to Freya’s Terms & Conditions and Privacy Policy.
                  </p>
                ) : null}
                {onSignOut ? (
                  <button type="button" className="auth-quiet" onClick={onSignOut}>
                    Sign out
                  </button>
                ) : null}
                <p className="auth-copy">© 2026 Anorexus. All rights reserved.</p>
              </div>
            </div>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="auth">
      <section className="auth-card">
        <h1>{title}</h1>
        <p>{copy}</p>
        {choices && onChoose ? (
          <div className="auth-choices">
            {choices.map((choice) => (
              <button key={choice.id} type="button" className="auth-choice" onClick={() => onChoose(choice.id)} disabled={primaryDisabled}>
                <span className="auth-choice-title">{choice.title}</span>
                <span className="auth-choice-detail">{choice.detail}</span>
              </button>
            ))}
          </div>
        ) : null}
        {error ? <p className="auth-error">{error}</p> : null}
        <div className="auth-actions">
          <Button variant="primary" className="auth-action" onClick={onPrimary} disabled={primaryDisabled}>
            {primary}
          </Button>
          {secondary && onSecondary ? (
            <Button variant="secondary" className="auth-action" onClick={onSecondary} disabled={primaryDisabled}>
              {secondary}
            </Button>
          ) : null}
          {onSignOut ? (
            <Button variant="nude" className="auth-action" onClick={onSignOut}>
              Sign out
            </Button>
          ) : null}
        </div>
      </section>
    </div>
  );
}

function GoogleIcon() {
  return (
    <span className="auth-google-icon">
      <img className="auth-google-base" src={googleMark} alt="" width="17" height="18" />
      <img className="auth-google-cut" src={googleCut} alt="" />
    </span>
  );
}
