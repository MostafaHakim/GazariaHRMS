// import { useEffect, useState } from "react";
// import { Navigate, useLocation } from "react-router-dom";
// import {
//   Factory,
//   Eye,
//   EyeOff,
//   LogIn,
//   AlertCircle,
//   Loader2,
// } from "lucide-react";

// import { useAppDispatch } from "../hooks/useAppDispatch";
// import { useAppSelector } from "../hooks/useAppSelector";
// import { login, clearAuthError } from "../features/auth/authSlice";
// import Logo from "../assets/logog.png";
// const Login = () => {
//   const dispatch = useAppDispatch();
//   const location = useLocation();
//   const { token, user, loading, error } = useAppSelector((s) => s.auth);

//   const [form, setForm] = useState({ username: "", password: "" });
//   const [show, setShow] = useState(false);

//   useEffect(() => () => dispatch(clearAuthError()), [dispatch]);

//   if (token && user) {
//     return (
//       <Navigate to={location.state?.from?.pathname || "/dashboard"} replace />
//     );
//   }

//   const handleSubmit = (e) => {
//     e.preventDefault();
//     dispatch(
//       login({ username: form.username.trim(), password: form.password }),
//     );
//   };

//   const inputClass =
//     "w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20";

//   return (
//     <div className="flex min-h-screen items-center justify-center bg-gray-200 p-4">
//       <div className="w-full max-w-md">
//         <form
//           onSubmit={handleSubmit}
//           className="space-y-5 rounded-b-2xl bg-white p-7 shadow-2xl"
//         >
//           <div className="flex flex-col items-center">
//             <img className="w-40" src={Logo} alt="" />
//           </div>

//           {error && (
//             <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
//               <AlertCircle size={16} className="mt-0.5 shrink-0" />
//               <span>{error}</span>
//             </div>
//           )}

//           <div>
//             <label
//               className="mb-1.5 block text-sm font-medium text-slate-700"
//               htmlFor="username"
//             >
//               Username
//             </label>
//             <input
//               id="username"
//               autoFocus
//               autoComplete="username"
//               className={inputClass}
//               value={form.username}
//               onChange={(e) => setForm({ ...form, username: e.target.value })}
//               required
//             />
//           </div>

//           <div>
//             <label
//               className="mb-1.5 block text-sm font-medium text-slate-700"
//               htmlFor="password"
//             >
//               Password
//             </label>
//             <div className="relative">
//               <input
//                 id="password"
//                 type={show ? "text" : "password"}
//                 autoComplete="current-password"
//                 className={`${inputClass} pr-11`}
//                 value={form.password}
//                 onChange={(e) => setForm({ ...form, password: e.target.value })}
//                 required
//               />
//               <button
//                 type="button"
//                 onClick={() => setShow((v) => !v)}
//                 className="absolute inset-y-0 right-0 px-3 text-slate-400 hover:text-slate-600"
//                 aria-label={show ? "Hide password" : "Show password"}
//               >
//                 {show ? <EyeOff size={18} /> : <Eye size={18} />}
//               </button>
//             </div>
//           </div>

//           <button
//             type="submit"
//             disabled={loading || !form.username || !form.password}
//             className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
//           >
//             {loading ? (
//               <Loader2 size={17} className="animate-spin" />
//             ) : (
//               <LogIn size={17} />
//             )}
//             {loading ? "Signing in..." : "Sign in"}
//           </button>
//         </form>
//       </div>
//     </div>
//   );
// };

// export default Login;
import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Eye, EyeOff, LogIn, AlertCircle, Loader2 } from "lucide-react";

import { useAppDispatch } from "../hooks/useAppDispatch";
import { useAppSelector } from "../hooks/useAppSelector";
import { login, clearAuthError } from "../features/auth/authSlice";
import Logo from "../assets/logog.png";

// Background image: nijer image use korte chaile local import koro, jemon:
// import BgImage from "../assets/login-bg.jpg";
const BG_IMAGE =
  // "https://images.unsplash.com/photo-1565793298595-6a879b1d9492?auto=format&fit=crop&w=2000&q=80";
  "https://images.pexels.com/photos/19931186/pexels-photo-19931186.png";

const Login = () => {
  const dispatch = useAppDispatch();
  const location = useLocation();
  const reduce = useReducedMotion();
  const { token, user, loading, error } = useAppSelector((s) => s.auth);

  const [form, setForm] = useState({ username: "", password: "" });
  const [show, setShow] = useState(false);

  useEffect(() => () => dispatch(clearAuthError()), [dispatch]);

  if (token && user) {
    return (
      <Navigate to={location.state?.from?.pathname || "/dashboard"} replace />
    );
  }

  const handleSubmit = (e) => {
    e.preventDefault();
    dispatch(
      login({ username: form.username.trim(), password: form.password }),
    );
  };

  const inputClass =
    "w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20";

  // One orchestrated entrance: card rises in, then fields follow in order.
  const card = {
    hidden: { opacity: 0, y: 32, scale: 0.97 },
    show: {
      opacity: 1,
      y: 0,
      scale: 1,
      transition: {
        duration: reduce ? 0 : 0.6,
        ease: [0.22, 1, 0.36, 1],
        when: "beforeChildren",
        staggerChildren: reduce ? 0 : 0.09,
      },
    },
  };

  const item = {
    hidden: { opacity: 0, y: reduce ? 0 : 14 },
    show: {
      opacity: 1,
      y: 0,
      transition: { duration: reduce ? 0 : 0.4, ease: "easeOut" },
    },
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gray-200 p-4">
      {/* Background image with slow zoom */}
      <motion.div
        aria-hidden="true"
        className="absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: `url(${BG_IMAGE})` }}
        initial={{ scale: 1.12, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: reduce ? 0 : 1.6, ease: "easeOut" }}
      />
      {/* Dark overlay so the card stays readable */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-linear-to-br from-slate-900/50 via-slate-900/30 to-slate-900/50"
      />

      <div className="relative z-10 w-full max-w-md">
        <motion.form
          onSubmit={handleSubmit}
          variants={card}
          initial="hidden"
          animate="show"
          className="space-y-5 rounded-b-2xl bg-white/70 p-7 shadow-2xl rounded-md"
        >
          <motion.div variants={item} className="flex flex-col items-center">
            <img className="w-40" src={Logo} alt="" />
          </motion.div>

          <AnimatePresence>
            {error && (
              <motion.div
                key="error"
                initial={{ opacity: 0, height: 0 }}
                animate={{
                  opacity: 1,
                  height: "auto",
                  x: reduce ? 0 : [0, -8, 8, -5, 5, 0],
                }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.4 }}
                className="overflow-hidden"
              >
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
                  <AlertCircle size={16} className="mt-0.5 shrink-0" />
                  <span>{error}</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <motion.div variants={item}>
            <label
              className="mb-1.5 block text-sm font-medium text-slate-700"
              htmlFor="username"
            >
              Username
            </label>
            <input
              id="username"
              autoFocus
              autoComplete="username"
              className={inputClass}
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              required
            />
          </motion.div>

          <motion.div variants={item}>
            <label
              className="mb-1.5 block text-sm font-medium text-slate-700"
              htmlFor="password"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="password"
                type={show ? "text" : "password"}
                autoComplete="current-password"
                className={`${inputClass} pr-11`}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                required
              />
              <button
                type="button"
                onClick={() => setShow((v) => !v)}
                className="absolute inset-y-0 right-0 px-3 text-slate-400 hover:text-slate-600"
                aria-label={show ? "Hide password" : "Show password"}
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={show ? "off" : "on"}
                    className="flex"
                    initial={{ opacity: 0, rotate: -40, scale: 0.7 }}
                    animate={{ opacity: 1, rotate: 0, scale: 1 }}
                    exit={{ opacity: 0, rotate: 40, scale: 0.7 }}
                    transition={{ duration: 0.15 }}
                  >
                    {show ? <EyeOff size={18} /> : <Eye size={18} />}
                  </motion.span>
                </AnimatePresence>
              </button>
            </div>
          </motion.div>

          <motion.div variants={item}>
            <motion.button
              type="submit"
              disabled={loading || !form.username || !form.password}
              whileHover={loading ? undefined : { scale: 1.02 }}
              whileTap={loading ? undefined : { scale: 0.97 }}
              transition={{ type: "spring", stiffness: 400, damping: 22 }}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <Loader2 size={17} className="animate-spin" />
              ) : (
                <LogIn size={17} />
              )}
              {loading ? "Signing in..." : "Sign in"}
            </motion.button>
          </motion.div>
        </motion.form>
      </div>
    </div>
  );
};

export default Login;
