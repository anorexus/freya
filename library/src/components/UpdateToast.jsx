import { Button } from "./Button.jsx";
import "./UpdateToast.css";

export function UpdateToast({ onReload }) {
  return (
    <div className="update-toast" role="status">
      <p>New version available</p>
      <Button variant="primary" onClick={onReload}>Reload</Button>
    </div>
  );
}
