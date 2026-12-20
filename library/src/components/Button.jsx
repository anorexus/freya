import { forwardRef, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { VoiceBeam } from "voice-glow";
import {
  scopeSvg,
  sync as syncIcon,
  add as addIcon,
  arrowDown,
  arrowUp,
  arrowLeft,
  arrowRight,
  trendUp,
  trendDown,
  all as allIcon,
  close as closeBasicIcon,
  deleteBasic as deleteIcon,
  check as checkIcon,
  edit as editIcon,
  menu as menuIcon,
  expenseBasic as expenseIcon,
  incomeBasic as incomeIcon,
  transferBasic as transferIcon,
  calendar as calendarIcon,
  time as timeIcon,
  user as userIcon,
  addOutline as addOutlineIcon,
  search as searchIcon,
  searchBasic as searchBasicIcon,
  back as backIcon,
} from "../assets/iconography/index.js";
import { accountMarkSvg } from "./accountMark.js";
import bcaMark from "../assets/wallets/bca.svg";
import gopayMark from "../assets/wallets/gopay.png";
import cashMark from "../assets/wallets/cash.svg";
import "./Button.css";

function Glyph({ svg }) {
  const uid = useId().replaceAll(':', "");
  return <span className="fy-glyph" dangerouslySetInnerHTML={{ __html: scopeSvg(svg, uid) }} />;
}

const SPINNER = `<svg class="fy-spin" width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="12" cy="12" r="8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;

// shortcut: pill preset turns 1× travel into ~74px of center travel, revisit if voice-glow's pill scale changes
const PILL_TRAVEL_PX = 74;

function prefersStill() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function ProcessingButton({ className, children = "Processing your transaction", ...props }) {
  const beamRef = useRef(null);
  const [travel, setTravel] = useState(2);
  const [still, setStill] = useState(prefersStill);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setStill(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  useLayoutEffect(() => {
    const el = beamRef.current;
    if (!el) {return undefined;}
    const fit = () => {
      const next = el.clientWidth / PILL_TRAVEL_PX;
      setTravel((current) => (Math.abs(current - next) < 0.05 ? current : next));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <VoiceBeam ref={beamRef} className="fy-voice" type="pill" theme="dark" processing paused={still} borderRadius={32} processingDuration={2.2} processingTravel={travel}>
      <Button variant="primary" className={["is-processing", "has-icon-left", className].filter(Boolean).join(" ")} aria-busy="true" aria-disabled="true" {...props}>
        <Glyph svg={SPINNER} />
        <span className="fy-shimmer" data-text={typeof children === "string" ? children : undefined}>{children}</span>
      </Button>
    </VoiceBeam>
  );
}

export const Button = forwardRef(function Button({ variant = "secondary", icon, rightIcon, iconOnly = false, className, children, ...props }, ref) {
  const iconRight = variant === "dropdown";
  const iconLeft = Boolean(icon) && !iconOnly && !iconRight;
  const textOnly = !iconLeft && !iconRight && !iconOnly && !rightIcon;
  const classes = [
    "fy-btn",
    `is-${variant}`,
    iconOnly ? "is-icon" : "",
    iconLeft ? "has-icon-left" : "",
    textOnly ? "is-text" : "",
    className,
  ].filter(Boolean).join(" ");

  return (
    <button ref={ref} type="button" className={classes} {...props}>
      {(iconLeft || iconOnly) && icon ? <Glyph svg={icon} /> : null}
      {variant === "dropdown" ? <span className="fy-btn-label">{children}</span> : children}
      {variant === "dropdown" ? <Glyph svg={arrowDown} /> : null}
      {rightIcon && !iconOnly ? <Glyph svg={rightIcon} /> : null}
    </button>
  );
});

function WalletMark({ id, icon, color }) {
  const uid = useId().replaceAll(':', "");
  if (id === "all") {
    return <span className="fy-wallet-mark is-all" dangerouslySetInnerHTML={{ __html: scopeSvg(allIcon, uid) }} />;
  }
  const style = { "--wallet": color || "#9E9E9E" };
  const svg = accountMarkSvg(icon, id, uid);
  if (svg) {return <span className="fy-wallet-mark is-sheet" style={style} dangerouslySetInnerHTML={{ __html: svg }} />;}
  if (id === "bca") {
    return (
      <span className="fy-wallet-mark is-bca" style={style}>
        <img src={bcaMark} alt="" />
      </span>
    );
  }
  if (id === "gopay") {
    return (
      <span className="fy-wallet-mark is-gopay" style={style}>
        <img src={gopayMark} alt="" />
      </span>
    );
  }
  return (
    <span className="fy-wallet-mark is-cash" style={style}>
      <img src={cashMark} alt="" />
    </span>
  );
}

export function DropMenu({ open, className, children }) {
  const [mounted, setMounted] = useState(false);
  const [state, setState] = useState("closed");

  useEffect(() => {
    if (open) {
      setMounted(true);
      setState("open");
    } else {
      setState("closed");
    }
  }, [open]);

  if (!mounted) {return null;}

  return (
    <ul
      className={["fy-wallet-menu", className].filter(Boolean).join(" ")}
      role="listbox"
      data-state={state}
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget && !open) {setMounted(false);}
      }}
    >
      {children}
    </ul>
  );
}

export function useDismiss(open, ref, close) {
  useEffect(() => {
    if (!open) {return undefined;}
    function onPointer(event) {
      if (!ref.current?.contains(event.target)) {close();}
    }
    function onKey(event) {
      if (event.key === "Escape") {close();}
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, ref, close]);
}

export function WalletDropdown({ wallets, value: valueProp, onChange, className, allLabel = "All accounts", emptyLabel }) {
  const [open, setOpen] = useState(false);
  const [inner, setInner] = useState("all");
  const value = valueProp ?? inner;
  const rootRef = useRef(null);
  const current = wallets.find((wallet) => wallet.id === value);
  const label = current ? current.name : (emptyLabel ?? allLabel);
  useDismiss(open, rootRef, () => setOpen(false));

  function choose(next) {
    if (valueProp === undefined) {setInner(next);}
    onChange?.(next);
    setOpen(false);
  }

  return (
    <div className={["fy-drop", "is-wallets", className].filter(Boolean).join(" ")} ref={rootRef}>
      <Button
        variant="dropdown"
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen((currentOpen) => !currentOpen)}
      >
        {label}
      </Button>
      <DropMenu open={open}>
          <li>
            <button
              type="button"
              role="option"
              aria-selected={value === "all"}
              onClick={() => choose("all")}
            >
              <WalletMark id="all" />
              {allLabel}
            </button>
          </li>
          {wallets.map((wallet) => (
            <li key={wallet.id}>
              <button
                type="button"
                role="option"
                aria-selected={wallet.id === value}
                onClick={() => choose(wallet.id)}
              >
                <WalletMark id={wallet.id} icon={wallet.icon} color={wallet.color} />
                {wallet.name}
              </button>
            </li>
          ))}
      </DropMenu>
    </div>
  );
}

export const buttonIcons = {
  sync: syncIcon,
  add: addIcon,
  arrowDown,
  arrowUp,
  arrowLeft,
  arrowRight,
  trendUp,
  trendDown,
  menu: menuIcon,
  close: closeBasicIcon,
  closeBasic: closeBasicIcon,
  delete: deleteIcon,
  check: checkIcon,
  edit: editIcon,
  expense: expenseIcon,
  income: incomeIcon,
  transfer: transferIcon,
  calendar: calendarIcon,
  time: timeIcon,
  user: userIcon,
  addOutline: addOutlineIcon,
  search: searchIcon,
  searchBasic: searchBasicIcon,
  back: backIcon,
};
