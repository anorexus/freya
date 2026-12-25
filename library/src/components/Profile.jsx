import { useId } from "react";
import { arrowLeft, arrowRight, category, importStatements, insight, library, logout, reset, scopeSvg, settings, user as userIcon } from "../assets/iconography/index.js";
import expenseSvg from "../assets/iconography/category/variants=expense.svg?raw";
import googleMark from "../assets/login/google.png";
import { startSwipeBack } from "../swipeBack.js";
import "./Profile.css";

function Icon({ svg, uid }) {
  return <span className="profile-icon" dangerouslySetInnerHTML={{ __html: scopeSvg(svg, uid) }} />;
}

/** Category circle (gradient, stroke, inner shadow) with the user glyph at 16px. */
export function guestUserMark(uid) {
  const glyph = [...userIcon.matchAll(/<path\b[^>]*\/>/g)].map((match) => match[0]).join("");
  // Avatar draws the 24 viewBox at 32px, so 0.5 lands the glyph on 16px.
  const fitted = `<g transform="translate(6 6) scale(0.5)">${glyph}</g>`;
  return scopeSvg(expenseSvg.replace(/<path [^>]*fill="#E8E8E8"\/>/, fitted), uid);
}
const guestCheck = guestUserMark("guest-check");
if (!guestCheck.includes("scale(0.5)") || !guestCheck.includes("linearGradient")) {
  throw new Error("guest avatar keeps a 16px user glyph on the category container");
}

export function Profile({ user = null, onBack = () => {}, onImport = null, onSignOut = null, onResetLedger = null, onLogIn = null, loginDisabled = false, onSettings = null, onCategories = null, onLibrary = null, onUxGoals = null }) {
  const uid = useId().replaceAll(":", "");
  const name = user?.name || "Profile";
  const email = user?.email || "";
  const initial = (user?.name || user?.email || "?").slice(0, 1);

  return (
    <main className="profile" onPointerDown={(event) => startSwipeBack(event, onBack)}>
      <header className="profile-bar">
        <button type="button" className="profile-back" onClick={onBack}>
          <Icon svg={arrowLeft} uid={uid} />
          Profile
        </button>
      </header>
      <div className="profile-rule" />
      <div className="profile-body">
        <section className="profile-card">
          <h2>More options</h2>
          <div className="profile-sheet">
            <div className="profile-user">
              <span className="profile-avatar">
                {user?.picture ? (
                  <img src={user.picture} alt="" referrerPolicy="no-referrer" />
                ) : user ? (
                  <span aria-hidden="true">{initial}</span>
                ) : (
                  <span className="profile-guest" aria-hidden="true" dangerouslySetInnerHTML={{ __html: guestUserMark(uid) }} />
                )}
              </span>
              <span className="profile-id">
                <span className="profile-name">{name}</span>
                {email ? <span className="profile-email">{email}</span> : null}
              </span>
            </div>
            <div className="profile-rule" />
            <button type="button" className="profile-row" onClick={onImport ?? undefined} disabled={!onImport}>
              <Icon svg={importStatements} uid={uid} />
              Import statements
              <span className="profile-chevron" aria-hidden="true" dangerouslySetInnerHTML={{ __html: scopeSvg(arrowRight, `${uid}-Import statements`.replaceAll(" ", "-")) }} />
            </button>
            <button type="button" className="profile-row" onClick={onCategories ?? undefined} disabled={!onCategories}>
              <Icon svg={category} uid={uid} />
              Categories
              <span className="profile-chevron" aria-hidden="true" dangerouslySetInnerHTML={{ __html: scopeSvg(arrowRight, `${uid}-Categories`) }} />
            </button>
            <button type="button" className="profile-row" onClick={onSettings ?? undefined} disabled={!onSettings}>
              <Icon svg={settings} uid={uid} />
              Settings
              <span className="profile-chevron" aria-hidden="true" dangerouslySetInnerHTML={{ __html: scopeSvg(arrowRight, `${uid}-Settings`.replaceAll(" ", "-")) }} />
            </button>
            <button type="button" className="profile-row" onClick={onLibrary ?? undefined} disabled={!onLibrary}>
              <Icon svg={library} uid={uid} />
              Library
              <span className="profile-chevron" aria-hidden="true" dangerouslySetInnerHTML={{ __html: scopeSvg(arrowRight, `${uid}-Library`.replaceAll(" ", "-")) }} />
            </button>
            <button type="button" className="profile-row" onClick={onUxGoals ?? undefined} disabled={!onUxGoals}>
              <Icon svg={insight} uid={uid} />
              UX goals
              <span className="profile-chevron" aria-hidden="true" dangerouslySetInnerHTML={{ __html: scopeSvg(arrowRight, `${uid}-UX-goals`) }} />
            </button>
            {onResetLedger ? (
              <button type="button" className="profile-row" onClick={() => {
                if (window.confirm("Reset the simulation ledger? Your changes will be lost.")) {onResetLedger();}
              }}>
                <Icon svg={reset} uid={uid} />
                Reset ledger
              </button>
            ) : null}
            <div className="profile-spacer" />
            <div className="profile-rule" />
            {user ? (
              <button type="button" className="profile-row" onClick={onSignOut ?? undefined} disabled={!onSignOut}>
                <Icon svg={logout} uid={uid} />
                Logout
              </button>
            ) : (
              <button type="button" className="profile-login" onClick={onLogIn ?? undefined} disabled={loginDisabled || !onLogIn}>
                <span>Sign in with Google</span>
                <span className="profile-google"><img src={googleMark} alt="" width="17" height="18" /></span>
              </button>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
