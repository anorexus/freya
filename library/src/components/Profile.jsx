import { useId } from "react";
import { arrowLeft, category, logout, scopeSvg, settings } from "../assets/iconography/index.js";
import "./Profile.css";

function Icon({ svg, uid }) {
  return <span className="profile-icon" dangerouslySetInnerHTML={{ __html: scopeSvg(svg, uid) }} />;
}

export function Profile({ user = null, onBack = () => {}, onCategory = null, onSignOut = null }) {
  const uid = useId().replaceAll(":", "");
  const name = user?.name || "Profile";
  const email = user?.email || "";
  const initial = (user?.name || user?.email || "?").slice(0, 1);

  return (
    <main className="profile">
      <header className="profile-bar">
        <button type="button" className="profile-back" onClick={onBack}>
          <Icon svg={arrowLeft} uid={uid} />
          Profile
        </button>
      </header>
      <div className="profile-rule" />
      <div className="profile-body">
        <section className="profile-card">
          <h2>More option</h2>
          <div className="profile-sheet">
            <div className="profile-user">
              <span className="profile-avatar">
                {user?.picture ? (
                  <img src={user.picture} alt="" referrerPolicy="no-referrer" />
                ) : (
                  <span aria-hidden="true">{initial}</span>
                )}
              </span>
              <span className="profile-id">
                <span className="profile-name">{name}</span>
                {email ? <span className="profile-email">{email}</span> : null}
              </span>
            </div>
            <div className="profile-rule" />
            <button type="button" className="profile-row" onClick={onCategory ?? undefined} disabled={!onCategory}>
              <Icon svg={category} uid={uid} />
              Category
            </button>
            <button type="button" className="profile-row is-settings" disabled>
              <Icon svg={settings} uid={uid} />
              Settings
            </button>
            <div className="profile-spacer" />
            <div className="profile-rule" />
            <button type="button" className="profile-row" onClick={onSignOut ?? undefined} disabled={!onSignOut}>
              <Icon svg={logout} uid={uid} />
              Logout
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
