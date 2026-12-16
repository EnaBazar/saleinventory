
import { useState } from "react";
import {
  LockKeyhole,
  User,
  Eye,
  EyeOff,
  ShoppingCart,
  ShieldCheck,
} from "lucide-react";

export default function AdminLogin({ apiRequest, onLogin }) {
  const [username, setUsername] = useState(
    () => localStorage.getItem("erp_saved_username") || ""
  );
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(e) {
    e.preventDefault();
    setError("");

    if (!username.trim() || !password) {
      setError("Username এবং Password দিন");
      return;
    }

    try {
      setLoading(true);

      const result = await apiRequest("/auth/login", {
        method: "POST",
        body: JSON.stringify({
          username: username.trim(),
          password,
        }),
      });

      localStorage.setItem("erp_saved_username", username.trim());
      onLogin(result.data.admin);
    } catch (err) {
      setError(err.message || "Login করা যায়নি");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="makkah-login-screen">
      <div className="makkah-login-decoration makkah-decoration-one" />
      <div className="makkah-login-decoration makkah-decoration-two" />

      <div className="makkah-login-card">
        <div className="makkah-login-heading">
          <h2>Welcome Back!</h2>
          <p>Sign in to access your business dashboard</p>
        </div>

        <form onSubmit={handleLogin}>

          <label className="makkah-login-label">
            Username
          </label>

          <div className="makkah-login-input">
            <User size={19} />
            <input
              type="text"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                localStorage.setItem(
                  "erp_saved_username",
                  e.target.value
                );
              }}
              placeholder="Enter your username"
              autoComplete="username"
            />
          </div>

          <label className="makkah-login-label">
            Password
          </label>

          <div className="makkah-login-input">
           

            <LockKeyhole size={19}/>

            <input
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
             autoComplete="new-password"
              style={{
                width: "100%",
                border: "none",
                outline: "none",
                padding: 13,
                fontSize: 15,
              }}
            />




          
          </div>

          {error && (
            <div className="makkah-login-error">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="makkah-login-button"
          >
            {loading ? (
              <>
                <span className="makkah-button-spinner" />
                Signing In...
              </>
            ) : (
              <>
                <LockKeyhole size={18} />
                LOGIN TO DASHBOARD
              </>
            )}
          </button>
        </form>

        <div className="makkah-login-security">
          <ShieldCheck size={17} />
          <span>SECURE ADMIN ACCESS</span>
        </div>

        <div className="makkah-login-footer">
          MAKKAH TRADERS • BUSINESS MANAGEMENT SYSTEM
        </div>

      </div>
    </div>
  );
}
