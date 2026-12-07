import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { apiClient, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useT } from "../lib/i18n";
import { AppIcon } from "../components/AppIcon";
import { LanguageToggle } from "../components/layout/widgets";
import PasswordInput from "../components/PasswordInput";
import AuthOpenSourceLink from "../components/AuthOpenSourceLink";

export default function Login() {
  const { t, lang, setLang } = useT();

  return (
    <main className="auth-screen">
      <section className="auth-panel" aria-labelledby="login-title">
        <header className="auth-header">
          <div className="auth-brand" id="login-title">
            <AppIcon name="clips" size={28} />
            <span>Shorts Factory</span>
          </div>
          <p className="auth-subtitle">{t("login.subtitleLogin")}</p>
          <LanguageToggle lang={lang} setLang={setLang} t={t} className="auth-language-toggle" />
        </header>
        <LoginForm />
        <AuthOpenSourceLink />
      </section>
    </main>
  );
}

function LoginForm() {
  const { setUser } = useAuth();
  const { t } = useT();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [locked, setLocked] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setLocked(false);
    try {
      const u = await apiClient.login(username.trim(), password);
      setUser(u);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (err.status === 423) setLocked(true); // account locked after too many tries
      } else {
        setError(t("login.errServerDown"));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <form className="auth-form" onSubmit={submit}>
        <label className="auth-field">
          <span className="auth-label">{t("login.username")}</span>
          <input
            id="login-username"
            name="username"
            className="auth-input"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            disabled={busy}
            autoFocus
            autoComplete="username"
          />
        </label>

        <label className="auth-field">
          <span className="auth-label">{t("login.password")}</span>
          <PasswordInput
            id="login-password"
            name="password"
            inputClassName="auth-input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={busy}
            autoComplete="current-password"
            showLabel={t("common.showPassword")}
            hideLabel={t("common.hidePassword")}
          />
        </label>

        {error && (
          <div className={`auth-alert ${locked ? "auth-alert--info" : ""}`} role="alert">
            <AppIcon name="warning" size={16} />
            <span>{error}</span>
          </div>
        )}

        <button className="auth-button auth-button--primary" disabled={busy || !username || !password}>
          {busy ? <span className="loading loading-spinner loading-sm" /> : <AppIcon name="login" size={16} />}
          {t("login.signIn")}
        </button>
      </form>

      <p className="auth-footer">
        {t("login.noAccount")}{" "}
        <Link className="auth-link" to="/register">
          {t("login.register")}
        </Link>
      </p>
    </>
  );
}
