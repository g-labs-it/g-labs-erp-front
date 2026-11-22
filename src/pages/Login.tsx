import { CSSProperties, KeyboardEvent, PointerEvent, useEffect, useRef, useState } from "react";
import { useNavigate, useLocation, Navigate, Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";
import "./login/lampLogin.css";

/* ---------- validation schema ---------- */
const schema = z.object({
  email: z.string().email("Please enter a valid email"),
  password: z.string().min(1, "Password is required"),
});
type FormData = z.infer<typeof schema>;

const FONT_URL = "https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700&display=swap";
const FIREFLY_COUNT = 18;
// How far down the string must be pulled to switch the lamp
const PULL_THRESHOLD = 30;

const random = (min: number, max: number) => Math.random() * (max - min) + min;

// Each firefly drifts between five random points of the screen
function makeFireflies(): CSSProperties[] {
  return Array.from({ length: FIREFLY_COUNT }, () => {
    const size = random(3, 7);
    const style: Record<string, string> = {
      width: `${size}px`,
      height: `${size}px`,
      "--duration": `${random(35, 65)}s`,
      "--delay": `${random(0, 3)}s`,
    };
    for (let n = 1; n <= 5; n++) {
      style[`--x${n}`] = `${random(0, 100)}vw`;
      style[`--y${n}`] = `${random(0, 100)}vh`;
    }
    return style as CSSProperties;
  });
}

/* ---------- component ---------- */
// The sign-in page: pull the lamp's string to switch it on and reveal the form. Adapted from
// "Animated Lamp Login" by Sahriar Saif (MIT): https://github.com/SahriarSaif/Animated-Lamp-Login
export default function Login() {
  const { isAuthenticated, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string })?.from ?? "/";

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [isOn, setIsOn] = useState(false);
  const [fireflies, setFireflies] = useState<CSSProperties[]>([]);
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0 });
  const emailRef = useRef<HTMLInputElement | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  // The Outfit font is only needed on this page
  useEffect(() => {
    if (document.querySelector(`link[href="${FONT_URL}"]`)) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = FONT_URL;
    document.head.appendChild(link);
  }, []);

  // While the lamp is off the form is hidden, so it can't be tabbed into either (React 18 has no
  // inert prop, so the attribute is set directly)
  useEffect(() => {
    formRef.current?.toggleAttribute("inert", !isOn);
  }, [isOn]);

  // Once the form is revealed, put the cursor in the email field
  useEffect(() => {
    if (!isOn) return;
    const timer = window.setTimeout(() => emailRef.current?.focus(), 400);
    return () => window.clearTimeout(timer);
  }, [isOn]);

  if (isAuthenticated) return <Navigate to={from} replace />;

  const toggleLamp = () => {
    const next = !isOn;
    setIsOn(next);
    setFireflies(next ? makeFireflies() : []);
  };

  const pointerDown = (e: PointerEvent<HTMLDivElement>) => {
    setDragging(true);
    dragStart.current = { x: e.clientX, y: e.clientY };
    setDrag({ x: 0, y: 0 });
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const pointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    const x = Math.max(-35, Math.min(35, (e.clientX - dragStart.current.x) * 0.3));
    const y = Math.min(180, Math.max(0, e.clientY - dragStart.current.y) * 0.6);
    setDrag({ x, y });
  };

  const pointerUp = () => {
    if (!dragging) return;
    setDragging(false);
    const pulled = drag.y > PULL_THRESHOLD;
    setDrag({ x: 0, y: 0 });
    if (pulled) toggleLamp();
  };

  // Keyboard users switch the lamp with Enter or Space on the string handle
  const handleKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggleLamp();
    }
  };

  async function onSubmit(data: FormData) {
    setLoading(true);
    try {
      await login(data.email, data.password);
      toast.success(`Welcome back! You are now signed in.`);
      navigate(from, { replace: true });
    } catch (caught) {
      const err = caught as {
        message?: string;
        response?: { status?: number; data?: { message?: string; errors?: string | Record<string, string | string[]> } };
      };
      const response = err.response;
      const status = response?.status;
      const responseData = response?.data;
      const msg = responseData?.message ?? err.message ?? "Login failed";

      if (status && status !== 200) {
        toast.warning(msg);
        if (responseData?.errors) {
          if (typeof responseData.errors === "string") {
            setError("root.serverError", {
              type: "server",
              message: responseData.errors,
            });
          } else if (typeof responseData.errors === "object") {
            Object.entries(responseData.errors).forEach(([key, value]) => {
              setError(key as keyof FormData, {
                type: "server",
                message: Array.isArray(value) ? value[0] : value,
              });
            });
          }
        }
      } else {
        toast.error(msg);
      }
    } finally {
      setLoading(false);
    }
  }

  const { ref: emailFieldRef, ...emailField } = register("email");

  return (
    <main className={`lamp-login room ${isOn ? "on" : ""}`}>
      <div className="room-light" />
      <div className="fireflies">
        {fireflies.map((style, index) => (
          <span key={index} className="firefly" style={style} />
        ))}
      </div>

      <section className="lamp-side">
        <div className="prompt" aria-hidden="true">
          Pull the string
          <i />
        </div>

        <div className="lamp-container">
          <div className="lamp-glow" />
          <div className="lamp-head" />
          <div className="light-beam" />
          <div className="lamp-stem" />
          <div className="lamp-base" />
          <div className="desk-surface" />

          <svg className="string-svg" aria-hidden="true">
            <path d={`M 0 0 L ${drag.x} ${80 + drag.y}`} />
          </svg>

          <div
            className={`string-handle ${dragging ? "dragging" : ""}`}
            style={{ transform: `translate(${drag.x}px, ${drag.y}px)` }}
            role="button"
            tabIndex={0}
            aria-label={isOn ? "Pull the lamp string to switch it off" : "Pull the lamp string to switch it on and sign in"}
            aria-pressed={isOn}
            onPointerDown={pointerDown}
            onPointerMove={pointerMove}
            onPointerUp={pointerUp}
            onPointerCancel={pointerUp}
            onKeyDown={handleKey}
          />
        </div>
      </section>

      <section className="login-side">
        <form
          className="glass login-card"
          onSubmit={handleSubmit(onSubmit)}
          noValidate
          aria-hidden={!isOn}
          ref={formRef}
        >
          <div className="glass-line" />

          <div className="login-heading">
            <h2>Welcome Back</h2>
            <p>Enter your details to access your account</p>
          </div>

          <div className="inputs">
            <div>
              <label className="input-wrap">
                <span className="input-icon mail-icon" aria-hidden="true" />
                <input
                  type="email"
                  placeholder="Email Address"
                  autoComplete="email"
                  aria-label="Email address"
                  aria-invalid={!!errors.email}
                  {...emailField}
                  ref={(element) => {
                    emailFieldRef(element);
                    emailRef.current = element;
                  }}
                />
              </label>
              {errors.email && <p className="field-error">{errors.email.message}</p>}
            </div>

            <div>
              <label className="input-wrap">
                <span className="input-icon lock-icon" aria-hidden="true" />
                <input
                  type={showPassword ? "text" : "password"}
                  placeholder="Password"
                  autoComplete="current-password"
                  aria-label="Password"
                  aria-invalid={!!errors.password}
                  className="has-toggle"
                  {...register("password")}
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </label>
              {errors.password && <p className="field-error">{errors.password.message}</p>}
            </div>
          </div>

          <Link to="/forgot-password" className="forgot-link">
            Forgot password?
          </Link>

          {errors.root?.serverError && <div className="server-error">{errors.root.serverError.message}</div>}

          <button className="sign-in" type="submit" disabled={loading}>
            {loading ? (
              <span className="sign-in-content">
                <Loader2 size={18} className="animate-spin" /> Signing in…
              </span>
            ) : (
              "Sign In"
            )}
          </button>

          <p className="login-footer">
            &copy; {new Date().getFullYear()} Developed By <b>G Labs IT Solutions</b>
          </p>
        </form>
      </section>
    </main>
  );
}
