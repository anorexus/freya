import { useEffect, useId, useRef, useState } from "react";
import { arrowLeft, scopeSvg } from "../assets/iconography/index.js";
import { startSwipeBack } from "../swipeBack.js";
import { ANSWERS, UX_GOALS } from "../uxGoals.js";
import { Pill } from "./Pill.jsx";
import "./Dashboard.css";
import "./DesignSystem.css";
import "./UxGoals.css";

const RULES = { id: "answers", name: "How the answer is decided" };
/** The rules table sits with the timeframe it serves. */
const CONTENTS = UX_GOALS.map((group, index) => ({ title: group.title, items: index === 0 ? [...group.screens, RULES] : group.screens }));
const NAMES = Object.fromEntries(CONTENTS.flatMap((group) => group.items.map((item) => [item.id, item.name])));

function openArticle(id) {
  const heading = document.getElementById(`ux-${id}`)?.querySelector("h3");
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  heading?.focus({ preventScroll: true });
  heading?.closest("article").scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
}

/** Text with [[id]] turned into a link to that article. */
function Linked({ children }) {
  return children.split(/\[\[(\w+)\]\]/).map((part, index) => index % 2
    ? <button key={index} type="button" className="ux-link" onClick={() => openArticle(part)}>{NAMES[part]}</button>
    : part);
}

function Notes({ title, items }) {
  if (!items) {return null;}
  return (
    <>
      <h4>{title}</h4>
      <ul>{items.map((item) => <li key={item}><Linked>{item}</Linked></li>)}</ul>
    </>
  );
}

function Article({ screen }) {
  return (
    <article id={`ux-${screen.id}`} className="ux-article">
      <h3 tabIndex={-1}>{screen.name}</h3>
      <p className="ux-question">{screen.question}</p>
      <p><Linked>{screen.about}</Linked></p>
      <h4>What’s on it</h4>
      <ul>
        {screen.shows.map(([name, why]) => <li key={name}><b>{name}.</b> <Linked>{why}</Linked></li>)}
      </ul>
      <h4>What doesn’t belong</h4>
      <p><Linked>{screen.avoid}</Linked></p>
      {screen.devices ? (
        <>
          <h4>Phone and desktop</h4>
          <p><Linked>{screen.devices}</Linked></p>
        </>
      ) : null}
      <Notes title="Decisions" items={screen.decided} />
      <Notes title="Known gaps" items={screen.gaps} />
    </article>
  );
}

function Rules() {
  return (
    <article id={`ux-${RULES.id}`} className="ux-article">
      <h3 id="ux-rules-title" tabIndex={-1}>{RULES.name}</h3>
      <p>Free to spend decides yes or no. Going over a budget only adds a warning.</p>
      <table aria-labelledby="ux-rules-title">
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
    </article>
  );
}

/** Read-only wiki: the question each screen answers. The text lives in uxGoals.js. */
export function UxGoalsPage({ onBack }) {
  const uid = useId().replaceAll(":", "");
  const page = useRef(null);
  const [reading, setReading] = useState("");

  // Marks the article under the top bar in the contents list.
  useEffect(() => {
    const seen = new Set();
    const articles = [...page.current.querySelectorAll(".ux-article")];
    const watch = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {seen.add(entry.target);} else {seen.delete(entry.target);}
      }
      const first = articles.find((article) => seen.has(article));
      if (first) {setReading(first.id.slice(3));}
    }, { rootMargin: "-120px 0px -60% 0px" });
    for (const article of articles) {watch.observe(article);}
    return () => watch.disconnect();
  }, []);

  return (
    <main ref={page} className="dash docs is-ux" onPointerDown={onBack ? (event) => startSwipeBack(event, onBack) : undefined}>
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
      <div className="docs-body ux-wiki">
        <p className="docs-lead">
          Freya reads money in three timeframes: present, future and past. The present comes first. Each screen answers one question. If a card doesn’t help answer it, it belongs on another screen.
        </p>
        <nav className="ux-contents" aria-label="Contents">
          <h2>Contents</h2>
          <ul>
            {CONTENTS.map((group) => (
              <li key={group.title}>
                {group.title}
                <ul>
                  {group.items.map((item) => (
                    <li key={item.id}>
                      <button type="button" aria-current={reading === item.id ? "location" : undefined} onClick={() => openArticle(item.id)}>{item.name}</button>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ux-articles">
          {UX_GOALS.map((group, index) => (
            <section key={group.title} className="docs-section">
              <div className="docs-head">
                <h2>{group.title}</h2>
                <p>{group.note}</p>
              </div>
              {group.screens.map((screen) => <Article key={screen.id} screen={screen} />)}
              {index === 0 ? <Rules /> : null}
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
