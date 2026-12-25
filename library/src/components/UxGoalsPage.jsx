import { useId, useState } from "react";
import { arrowDown, arrowLeft, scopeSvg } from "../assets/iconography/index.js";
import { startSwipeBack } from "../swipeBack.js";
import { ANSWERS, UX_GOALS } from "../uxGoals.js";
import { Pill } from "./Pill.jsx";
import "./Dashboard.css";
import "./FreeToSpendCard.css";
import "./Settings.css";
import "./UxGoals.css";

function Fact({ label, children }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function Goal({ screen, uid, startOpen }) {
  const [open, setOpen] = useState(startOpen);
  const panel = `${uid}-${screen.id}`;
  return (
    <li>
      <h3>
        <button type="button" className="set-row" aria-expanded={open} aria-controls={panel} onClick={() => setOpen((on) => !on)}>
          <span className="set-text">
            {screen.question}
            <small>{screen.name}</small>
          </span>
          <span className="set-icon ux-arrow" aria-hidden="true" dangerouslySetInnerHTML={{ __html: scopeSvg(arrowDown, `${panel}-arrow`) }} />
        </button>
      </h3>
      <div id={panel} className={`sts-fold ux-fold${open ? " is-open" : ""}`} inert={!open}>
        <div>
          <dl className="ux-facts">
            <Fact label="When you open it">{screen.when}</Fact>
            <Fact label="What you decide">{screen.decision}</Fact>
            <Fact label="What helps you decide">
              <ul>
                {screen.shows.map(([name, why]) => <li key={name}><b>{name}</b>{why}</li>)}
              </ul>
            </Fact>
            <Fact label="What doesn't belong here">{screen.avoid}</Fact>
            {screen.devices ? <Fact label="Phone and desktop">{screen.devices}</Fact> : null}
            {screen.gaps ? (
              <Fact label="Known gaps">
                <ul>{screen.gaps.map((gap) => <li key={gap}>{gap}</li>)}</ul>
              </Fact>
            ) : null}
          </dl>
        </div>
      </div>
    </li>
  );
}

/** Read-only: the question each screen answers. The text lives in uxGoals.js. */
export function UxGoalsPage({ onBack }) {
  const uid = useId().replaceAll(":", "");
  return (
    <main className="dash is-ux" onPointerDown={onBack ? (event) => startSwipeBack(event, onBack) : undefined}>
      <header className="dash-bar">
        <h1 className="dash-title">
          {onBack ? (
            <button type="button" className="plan-back" aria-label="Back" onClick={() => onBack()}>
              <span dangerouslySetInnerHTML={{ __html: scopeSvg(arrowLeft, `${uid}-back`) }} />
            </button>
          ) : null}
          UX goals
        </h1>
      </header>
      <div className="dash-content">
        <p className="ux-intro">Each screen answers one question. If a card doesn't help answer it, it belongs on another screen.</p>
        {UX_GOALS.map((group, index) => (
          <section className="set-card" key={group.title}>
            <h2>{group.title}</h2>
            <ul className="set-sheet ux-list">
              {group.screens.map((screen) => <Goal key={screen.id} screen={screen} uid={uid} startOpen={screen.id === "dashboard"} />)}
            </ul>
            {index === 0 ? (
              <>
                <h2 id={`${uid}-answers`}>How the answer is decided</h2>
                <div className="set-sheet ux-answers">
                  <p>Free to spend decides yes or no. Going over a budget only adds a warning.</p>
                  <table aria-labelledby={`${uid}-answers`}>
                    <thead>
                      <tr><th scope="col">Free to spend</th><th scope="col">Budget</th><th scope="col">Answer</th></tr>
                    </thead>
                    <tbody>
                      {ANSWERS.map((row) => (
                        <tr key={row.answer}>
                          <td>{row.free}</td>
                          <td>{row.budget}</td>
                          <td><Pill tone={row.tone}>{row.answer}</Pill></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : null}
          </section>
        ))}
      </div>
    </main>
  );
}
