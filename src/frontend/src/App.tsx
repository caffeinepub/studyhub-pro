import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import type {
  Branch,
  Chapter,
  College,
  Material,
  PendingTeacher,
  Question,
  QuestionOption,
  ResultDetail,
  Semester,
  Subject,
  Syllabus,
  Test,
  TestResult,
  Topic,
  User,
} from "./backend.d";
import { getStorageClient } from "./config";
import { useActor } from "./hooks/useActor";
import type { StorageClient } from "./utils/StorageClient";

// ── Types ────────────────────────────────────────────────────────────────────
type Page = "login" | "student" | "admin" | "owner";
type StuTab = "syllabus" | "notes" | "pyq" | "lab" | "video" | "tests";
type AdmTab =
  | "colleges"
  | "branches"
  | "semesters"
  | "subjects"
  | "syllabus"
  | "upload"
  | "manage"
  | "tests"
  | "students"
  | "results";

interface QField {
  text: string;
  imageData: string;
  options: { text: string; imageData: string }[];
  correct: number | number[];
  multiCorrect: boolean;
  solutionText: string;
  solutionImageData: string;
}

interface ActiveTest {
  test: Test;
  questions: Question[];
  answers: (number | number[] | null)[];
  curQ: number;
  timerLeft: number;
  submitted: boolean;
  resultDetails: ResultDetail[];
  score: number;
  total: number;
}

// ── Helpers ──────────────────────────────────────────────────────────────────
// biome-ignore lint/correctness/noUnusedVariables: utility kept for future use
function esc(s: unknown): string {
  if (s === null || s === undefined) return "";
  return String(s).replace(
    /[&<>"']/g,
    (m) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        m
      ] ?? m,
  );
}

function parseCorrect(c: string): number | number[] {
  try {
    const v = JSON.parse(c);
    return v;
  } catch {
    return 0;
  }
}

function optLabel(
  options: QuestionOption[],
  idx: number | number[] | null,
): string {
  if (idx === null || idx === undefined) return "";
  if (Array.isArray(idx)) {
    return idx.map((i) => options[i]?.text ?? "").join(", ");
  }
  return options[idx]?.text ?? "";
}

function Msg({ text, type }: { text: string; type: string }) {
  if (!text) return null;
  const el = <div className={`alert alert-${type}`}>{text}</div>;
  return el;
}

function Loading({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,.7)",
        zIndex: 99999,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "column",
        gap: "1rem",
      }}
    >
      <div className="spinner-ring" />
      <div style={{ color: "#3b82f6", fontSize: ".85rem" }}>Loading…</div>
    </div>
  );
}

function PwInput({
  id: _id,
  placeholder,
  value,
  onChange,
}: {
  id: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="pw-w">
      <input
        type={show ? "text" : "password"}
        className="fg"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <button
        type="button"
        className="pw-eye"
        onClick={() => setShow((s) => !s)}
      >
        <i className={`bi bi-eye${show ? "-slash" : ""}`} />
      </button>
    </div>
  );
}

// Render a stored imageData value: base64 image, or a blobhash download link
function ImageOrFileRef({
  data,
  storageClient,
  style,
}: {
  data: string | null | undefined;
  storageClient?: StorageClient | null;
  style?: { [key: string]: string | number | undefined };
}) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!data) return;
    if (data.startsWith("blobhash:")) {
      const parts = data.substring("blobhash:".length).split("|");
      const hash = parts[1] ?? "";
      if (hash && storageClient) {
        storageClient
          .getDirectURL(hash)
          .then(setUrl)
          .catch(() => {});
      }
    }
  }, [data, storageClient]);

  if (!data) return null;
  if (data.startsWith("blobhash:")) {
    const parts = data.substring("blobhash:".length).split("|");
    const filename = parts[0] ?? "file";
    if (url) {
      return (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            color: "#60a5fa",
            fontSize: ".8rem",
            display: "block",
            marginTop: ".25rem",
            ...style,
          }}
        >
          📎 {filename}
        </a>
      );
    }
    return (
      <small
        style={{ color: "#86efac", display: "block", marginTop: ".25rem" }}
      >
        📎 {filename}
      </small>
    );
  }
  return (
    <img
      src={data}
      alt=""
      style={{
        maxHeight: 200,
        maxWidth: "100%",
        borderRadius: ".5rem",
        ...style,
      }}
    />
  );
}

// ── Main App ─────────────────────────────────────────────────────────────────
export default function App() {
  const { actor } = useActor();
  const [page, setPage] = useState<Page>("login");
  const [loading, setLoading] = useState(false);
  const [cu, setCu] = useState<User | null>(null);

  // Meta
  const [branches, setBranches] = useState<Branch[]>([]);
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [colleges, setColleges] = useState<College[]>([]);

  const loadMeta = useCallback(async () => {
    if (!actor) return;
    const [brs, sms, subs, cols] = await Promise.all([
      actor.getBranches(),
      actor.getSemesters(),
      actor.getSubjects(),
      actor.getColleges(),
    ]);
    setBranches(brs);
    setSemesters(sms);
    setSubjects(subs);
    setColleges(cols);
  }, [actor]);

  useEffect(() => {
    if (actor) loadMeta();
  }, [actor, loadMeta]);

  const storageClient = useRef<StorageClient | null>(null);
  useEffect(() => {
    getStorageClient().then((sc) => {
      storageClient.current = sc;
      if (actor) sc.setActor(actor);
    });
  }, [actor]);

  useEffect(() => {
    if (actor && storageClient.current) {
      storageClient.current.setActor(actor);
    }
  }, [actor]);

  const getFileUrl = useCallback(
    async (blobId: string): Promise<string | null> => {
      if (!blobId || !storageClient.current) return null;
      try {
        return await storageClient.current.getDirectURL(blobId);
      } catch {
        return null;
      }
    },
    [],
  );

  if (page === "login")
    return (
      <LoginPage
        actor={actor}
        loading={loading}
        setLoading={setLoading}
        onLogin={(u) => {
          setCu(u);
          loadMeta();
          if (u.role === "owner") setPage("owner");
          else if (u.role === "teacher" || u.role === "admin") setPage("admin");
          else setPage("student");
        }}
      />
    );
  if (page === "student" && cu)
    return (
      <StudentPage
        actor={actor}
        cu={cu}
        branches={branches}
        semesters={semesters}
        subjects={subjects}
        colleges={colleges}
        loading={loading}
        setLoading={setLoading}
        getFileUrl={getFileUrl}
        storageClient={storageClient.current}
        onLogout={() => {
          setCu(null);
          setPage("login");
        }}
        onRefreshMeta={loadMeta}
      />
    );
  if (page === "admin" && cu)
    return (
      <AdminPage
        actor={actor}
        cu={cu}
        branches={branches}
        semesters={semesters}
        subjects={subjects}
        colleges={colleges}
        loading={loading}
        setLoading={setLoading}
        getFileUrl={getFileUrl}
        storageClient={storageClient.current}
        onLogout={() => {
          setCu(null);
          setPage("login");
        }}
        onRefreshMeta={loadMeta}
      />
    );
  if (page === "owner" && cu)
    return (
      <OwnerPage
        actor={actor}
        cu={cu}
        branches={branches}
        semesters={semesters}
        subjects={subjects}
        colleges={colleges}
        loading={loading}
        setLoading={setLoading}
        getFileUrl={getFileUrl}
        storageClient={storageClient.current}
        onLogout={() => {
          setCu(null);
          setPage("login");
        }}
        onRefreshMeta={loadMeta}
      />
    );
  return <Loading show={true} />;
}

// ══════════════════════════════════════════════════════════════════════════════
// LOGIN PAGE
// ══════════════════════════════════════════════════════════════════════════════
function LoginPage({
  actor,
  loading,
  setLoading,
  onLogin,
}: {
  actor: ReturnType<typeof useActor>["actor"];
  loading: boolean;
  setLoading: (v: boolean) => void;
  onLogin: (u: User) => void;
}) {
  // loginTab: which role section is active
  const [loginTab, setLoginTab] = useState<"student" | "teacher" | "owner">(
    "student",
  );
  // form mode per tab
  const [stuForm, setStuForm] = useState<"login" | "reg">("login");
  const [tchForm, setTchForm] = useState<"login" | "reg">("login");

  // shared login fields (each tab has its own)
  const [oUser, setOUser] = useState("");
  const [oPass, setOPass] = useState("");
  const [tUser, setTUser] = useState("");
  const [tPass, setTPass] = useState("");
  const [sUser, setSUser] = useState("");
  const [sPass, setSPass] = useState("");

  // student registration
  const [srUser, setSrUser] = useState("");
  const [srPass, setSrPass] = useState("");
  const [srPass2, setSrPass2] = useState("");
  const [srPhone, setSrPhone] = useState("");

  // teacher registration
  const [trUser, setTrUser] = useState("");
  const [trPass, setTrPass] = useState("");
  const [trPass2, setTrPass2] = useState("");
  const [trPhone, setTrPhone] = useState("");

  const [msg, setMsg] = useState("");
  const [msgType, setMsgType] = useState("danger");

  const showMsg = (m: string, t = "danger") => {
    setMsg(m);
    setMsgType(t);
    setTimeout(() => setMsg(""), 4000);
  };

  const doLogin = async (
    e: React.FormEvent,
    username: string,
    password: string,
    expectedRole?: string,
  ) => {
    e.preventDefault();
    if (!actor) return;
    setLoading(true);
    try {
      const res = await actor.login(username.trim(), password);
      if (!res) {
        showMsg("Invalid credentials");
        return;
      }
      const u = res;
      if (u.banned) {
        showMsg("Your account is banned.");
        return;
      }
      if (expectedRole && u.role !== expectedRole) {
        showMsg(`This login section is for ${expectedRole}s only.`);
        return;
      }
      onLogin(u);
    } catch (err) {
      showMsg(`Error: ${String(err)}`);
    } finally {
      setLoading(false);
    }
  };

  const doStudentReg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor) return;
    if (srPass !== srPass2) {
      showMsg("Passwords do not match");
      return;
    }
    if (srPass.length < 4) {
      showMsg("Min 4 characters", "warning");
      return;
    }
    setLoading(true);
    try {
      const res = await actor.register(
        srUser.trim(),
        srPass,
        srPhone.trim() ? srPhone.trim() : null,
      );
      if (!res.ok) {
        showMsg(res.msg);
        return;
      }
      showMsg("Registered! Login now.", "success");
      setStuForm("login");
    } catch (err) {
      showMsg(`Error: ${String(err)}`);
    } finally {
      setLoading(false);
    }
  };

  const doTeacherReg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor) return;
    if (trPass !== trPass2) {
      showMsg("Passwords do not match");
      return;
    }
    if (trPass.length < 4) {
      showMsg("Min 4 characters", "warning");
      return;
    }
    setLoading(true);
    try {
      const res = await actor.registerTeacher(
        trUser.trim(),
        trPass,
        trPhone.trim() ? trPhone.trim() : null,
      );
      if (!res.ok) {
        showMsg(res.msg);
        return;
      }
      showMsg(
        "Registration submitted! Awaiting Super Admin approval.",
        "success",
      );
      setTchForm("login");
    } catch (err) {
      showMsg(`Error: ${String(err)}`);
    } finally {
      setLoading(false);
    }
  };

  const tabStyle = (active: boolean) => ({
    flex: 1,
    padding: ".5rem .75rem",
    border: "none",
    borderBottom: active ? "2px solid #3b82f6" : "2px solid transparent",
    background: "transparent",
    color: active ? "#60a5fa" : "#94a3b8",
    fontWeight: active ? 700 : 400,
    cursor: "pointer",
    fontSize: ".85rem",
    transition: "all .2s",
  });

  return (
    <>
      <Loading show={loading} />
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          minHeight: "100vh",
          padding: "1rem",
        }}
      >
        <div
          className="glass"
          style={{
            padding: "2rem",
            width: "100%",
            maxWidth: "440px",
            textAlign: "center",
          }}
        >
          <i
            className="bi bi-cpu"
            style={{ fontSize: "2.5rem", color: "#3b82f6" }}
          />
          <h2
            style={{
              fontWeight: 800,
              marginTop: ".5rem",
              background: "linear-gradient(135deg,#60a5fa,#c084fc)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              backgroundClip: "text",
            }}
          >
            StudyHub Pro
          </h2>
          <p
            style={{
              color: "#94a3b8",
              fontSize: ".85rem",
              marginBottom: "1.5rem",
            }}
          >
            Next-gen learning platform
          </p>

          {/* Role tabs */}
          <div
            style={{
              display: "flex",
              borderBottom: "1px solid #334155",
              marginBottom: "1.5rem",
            }}
          >
            <button
              type="button"
              style={tabStyle(loginTab === "student")}
              onClick={() => {
                setLoginTab("student");
                setMsg("");
              }}
            >
              🎓 User
            </button>
            <button
              type="button"
              style={tabStyle(loginTab === "teacher")}
              onClick={() => {
                setLoginTab("teacher");
                setMsg("");
              }}
            >
              📚 Admin
            </button>
            <button
              type="button"
              style={tabStyle(loginTab === "owner")}
              onClick={() => {
                setLoginTab("owner");
                setMsg("");
              }}
            >
              👑 Super Admin
            </button>
          </div>

          {/* OWNER LOGIN */}
          {loginTab === "owner" && (
            <form
              onSubmit={(e) => doLogin(e, oUser, oPass, "owner")}
              style={{ textAlign: "left" }}
            >
              <div
                style={{
                  background: "rgba(251,191,36,.08)",
                  border: "1px solid rgba(251,191,36,.3)",
                  borderRadius: ".5rem",
                  padding: ".6rem .75rem",
                  marginBottom: "1rem",
                  fontSize: ".8rem",
                  color: "#fbbf24",
                }}
              >
                👑 Super Admin Login — full platform control
              </div>
              <input
                className="fg"
                style={{ marginBottom: ".5rem" }}
                placeholder="Super Admin username"
                value={oUser}
                onChange={(e) => setOUser(e.target.value)}
                required
              />
              <div style={{ marginBottom: "1rem" }}>
                <PwInput
                  id="op"
                  placeholder="Password"
                  value={oPass}
                  onChange={setOPass}
                />
              </div>
              <button
                type="submit"
                className="btn-neon"
                style={{
                  width: "100%",
                  background: "linear-gradient(135deg,#f59e0b,#d97706)",
                }}
              >
                Login as Super Admin
              </button>
            </form>
          )}

          {/* TEACHER LOGIN / REGISTER */}
          {loginTab === "teacher" && tchForm === "login" && (
            <form
              onSubmit={(e) => doLogin(e, tUser, tPass, "teacher")}
              style={{ textAlign: "left" }}
            >
              <div
                style={{
                  background: "rgba(249,115,22,.08)",
                  border: "1px solid rgba(249,115,22,.3)",
                  borderRadius: ".5rem",
                  padding: ".6rem .75rem",
                  marginBottom: "1rem",
                  fontSize: ".8rem",
                  color: "#fb923c",
                }}
              >
                📚 Admin Login — manage content and users
              </div>
              <input
                className="fg"
                style={{ marginBottom: ".5rem" }}
                placeholder="Admin username"
                value={tUser}
                onChange={(e) => setTUser(e.target.value)}
                required
              />
              <div style={{ marginBottom: "1rem" }}>
                <PwInput
                  id="tp"
                  placeholder="Password"
                  value={tPass}
                  onChange={setTPass}
                />
              </div>
              <button
                type="submit"
                className="btn-neon"
                style={{
                  width: "100%",
                  background: "linear-gradient(135deg,#f97316,#ec4899)",
                }}
              >
                Login as Admin
              </button>
              <hr style={{ margin: "1rem 0", borderColor: "#334155" }} />
              <button
                type="button"
                className="btn-gl"
                style={{ width: "100%" }}
                onClick={() => setTchForm("reg")}
              >
                Register as Admin
              </button>
              <p
                style={{
                  fontSize: ".75rem",
                  color: "#64748b",
                  marginTop: ".5rem",
                  textAlign: "center",
                }}
              >
                Admin registration requires Super Admin approval
              </p>
            </form>
          )}

          {loginTab === "teacher" && tchForm === "reg" && (
            <form onSubmit={doTeacherReg} style={{ textAlign: "left" }}>
              <div
                style={{
                  background: "rgba(249,115,22,.08)",
                  border: "1px solid rgba(249,115,22,.3)",
                  borderRadius: ".5rem",
                  padding: ".6rem .75rem",
                  marginBottom: "1rem",
                  fontSize: ".8rem",
                  color: "#fb923c",
                }}
              >
                📋 Admin registration — pending Super Admin approval
              </div>
              <input
                className="fg"
                style={{ marginBottom: ".5rem" }}
                placeholder="Username"
                value={trUser}
                onChange={(e) => setTrUser(e.target.value)}
                required
              />
              <div style={{ marginBottom: ".5rem" }}>
                <PwInput
                  id="trp"
                  placeholder="Password"
                  value={trPass}
                  onChange={setTrPass}
                />
              </div>
              <div style={{ marginBottom: ".5rem" }}>
                <PwInput
                  id="trp2"
                  placeholder="Confirm Password"
                  value={trPass2}
                  onChange={setTrPass2}
                />
              </div>
              <input
                className="fg"
                style={{ marginBottom: "1rem" }}
                placeholder="Mobile (optional)"
                value={trPhone}
                onChange={(e) => setTrPhone(e.target.value)}
              />
              <button
                type="submit"
                className="btn-neon"
                style={{ width: "100%" }}
              >
                Submit Registration
              </button>
              <button
                type="button"
                className="btn-gl"
                style={{ width: "100%", marginTop: ".5rem" }}
                onClick={() => setTchForm("login")}
              >
                ← Back to Login
              </button>
            </form>
          )}

          {/* STUDENT LOGIN / REGISTER */}
          {loginTab === "student" && stuForm === "login" && (
            <form
              onSubmit={(e) => doLogin(e, sUser, sPass, "student")}
              style={{ textAlign: "left" }}
            >
              <input
                className="fg"
                style={{ marginBottom: ".5rem" }}
                placeholder="Username"
                value={sUser}
                onChange={(e) => setSUser(e.target.value)}
                required
              />
              <div style={{ marginBottom: "1rem" }}>
                <PwInput
                  id="sp"
                  placeholder="Password"
                  value={sPass}
                  onChange={setSPass}
                />
              </div>
              <button
                type="submit"
                className="btn-neon"
                style={{ width: "100%" }}
              >
                Login
              </button>
              <div
                style={{
                  textAlign: "center",
                  marginTop: ".75rem",
                  fontSize: ".85rem",
                  color: "#94a3b8",
                }}
              >
                Forgot password? Contact your admin to reset.
              </div>
              <hr style={{ margin: "1rem 0", borderColor: "#334155" }} />
              <button
                type="button"
                className="btn-gl"
                style={{ width: "100%" }}
                onClick={() => setStuForm("reg")}
              >
                Create user account
              </button>
            </form>
          )}

          {loginTab === "student" && stuForm === "reg" && (
            <form onSubmit={doStudentReg} style={{ textAlign: "left" }}>
              <input
                className="fg"
                style={{ marginBottom: ".5rem" }}
                placeholder="Username"
                value={srUser}
                onChange={(e) => setSrUser(e.target.value)}
                required
              />
              <div style={{ marginBottom: ".5rem" }}>
                <PwInput
                  id="srp"
                  placeholder="Password"
                  value={srPass}
                  onChange={setSrPass}
                />
              </div>
              <div style={{ marginBottom: ".5rem" }}>
                <PwInput
                  id="srp2"
                  placeholder="Confirm Password"
                  value={srPass2}
                  onChange={setSrPass2}
                />
              </div>
              <input
                className="fg"
                style={{ marginBottom: "1rem" }}
                placeholder="Mobile (optional, e.g. +91xxxxxxxxxx)"
                value={srPhone}
                onChange={(e) => setSrPhone(e.target.value)}
              />
              <button
                type="submit"
                className="btn-neon"
                style={{ width: "100%" }}
              >
                Register
              </button>
              <button
                type="button"
                className="btn-gl"
                style={{ width: "100%", marginTop: ".5rem" }}
                onClick={() => setStuForm("login")}
              >
                ← Back to Login
              </button>
            </form>
          )}

          <Msg text={msg} type={msgType} />
        </div>
      </div>
    </>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// STUDENT PAGE
// ══════════════════════════════════════════════════════════════════════════════
function StudentPage({
  actor,
  cu,
  branches,
  semesters,
  subjects,
  colleges,
  loading,
  setLoading,
  getFileUrl,
  storageClient,
  onLogout,
  onRefreshMeta,
}: {
  actor: ReturnType<typeof useActor>["actor"];
  cu: User;
  branches: Branch[];
  semesters: Semester[];
  subjects: Subject[];
  colleges: College[];
  loading: boolean;
  setLoading: (v: boolean) => void;
  getFileUrl: (id: string) => Promise<string | null>;
  storageClient: StorageClient | null;
  onLogout: () => void;
  onRefreshMeta: () => void;
}) {
  const [selCollege, setSelCollege] = useState("");
  const [selBr, setSelBr] = useState("");
  const [selSm, setSelSm] = useState("");
  const [curSub, setCurSub] = useState<Subject | null>(null);
  const [stuTab, setStuTab] = useState<StuTab>("syllabus");
  const [showPwBox, setShowPwBox] = useState(false);
  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [cfPw, setCfPw] = useState("");
  const [pwMsg, setPwMsg] = useState("");
  const [pwMsgT, setPwMsgT] = useState("danger");
  const [activeTest, setActiveTest] = useState<ActiveTest | null>(null);
  const [perfData, setPerfData] = useState<{
    test: Test;
    results: TestResult[];
  } | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const showMsg = (m: string, t = "danger") => {
    setPwMsg(m);
    setPwMsgT(t);
    setTimeout(() => setPwMsg(""), 3500);
  };

  const doChPw = async () => {
    if (!actor) return;
    if (!curPw || !newPw || !cfPw) {
      showMsg("Fill all fields", "warning");
      return;
    }
    if (newPw !== cfPw) {
      showMsg("Passwords do not match");
      return;
    }
    if (newPw.length < 4) {
      showMsg("Min 4 characters", "warning");
      return;
    }
    setLoading(true);
    try {
      const r = await actor.changePassword(cu.id, curPw, newPw);
      if (!r.ok) {
        showMsg(r.msg);
        return;
      }
      showMsg("Password updated!", "success");
      setTimeout(() => setShowPwBox(false), 1600);
    } catch (e) {
      showMsg(String(e));
    } finally {
      setLoading(false);
    }
  };

  const collegeBranches = selCollege
    ? branches.filter((b) => b.collegeId === selCollege)
    : branches;
  const filteredSubs = subjects.filter(
    (s) => s.branchId === selBr && s.semesterId === selSm,
  );

  const startTest = async (testId: string) => {
    if (!actor) return;
    setLoading(true);
    const tr = await actor.getTest(testId);
    setLoading(false);
    if (!tr) return;
    const t = tr;
    let qs = [...t.questions];
    if (t.shuffle)
      for (let i = qs.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [qs[i], qs[j]] = [qs[j], qs[i]];
      }
    const answers: (number | number[] | null)[] = qs.map((q) =>
      q.multiCorrect ? [] : null,
    );
    const at: ActiveTest = {
      test: t,
      questions: qs,
      answers,
      curQ: 0,
      timerLeft: Number(t.duration) * 60,
      submitted: false,
      resultDetails: [],
      score: 0,
      total: 0,
    };
    setActiveTest(at);
    if (Number(t.duration) > 0) {
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = setInterval(() => {
        setActiveTest((prev) => {
          if (!prev || prev.submitted) return prev;
          const left = prev.timerLeft - 1;
          if (left <= 0) {
            clearInterval(timerRef.current!);
            return { ...prev, timerLeft: 0 };
          }
          return { ...prev, timerLeft: left };
        });
      }, 1000);
    }
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: intentionally watching timerLeft only
  useEffect(() => {
    if (
      activeTest &&
      !activeTest.submitted &&
      Number(activeTest.test.duration) > 0 &&
      activeTest.timerLeft <= 0
    ) {
      submitTest(activeTest);
    }
  }, [activeTest?.timerLeft]);

  const submitTest = async (at: ActiveTest) => {
    if (!actor || at.submitted) return;
    if (timerRef.current) clearInterval(timerRef.current);
    const qs = at.questions;
    const neg = at.test.negMarks;
    const partial = at.test.partialMarking;
    const mpq = at.test.marksPerQ;
    let score = 0;
    const details: ResultDetail[] = qs.map((q, i) => {
      const ans = at.answers[i];
      const correctRaw = parseCorrect(q.correct);
      let sc = 0;
      if (q.multiCorrect) {
        const cs = Array.isArray(correctRaw)
          ? correctRaw
          : [correctRaw as number];
        const sel = (Array.isArray(ans) ? ans : []) as number[];
        const right = sel.filter((x) => cs.includes(x)).length;
        const wrong = sel.filter((x) => !cs.includes(x)).length;
        if (partial) sc = Math.max(0, right * (mpq / cs.length) - wrong * neg);
        else if (right === cs.length && wrong === 0) sc = mpq;
        else if (wrong > 0) sc = -neg;
      } else {
        if (ans === null) sc = 0;
        else if (ans === correctRaw) sc = mpq;
        else sc = -neg;
      }
      score += sc;
      return {
        qText: q.text,
        sc,
        answeredIdxs: JSON.stringify(ans),
        correctIdxs: q.correct,
        answeredLabel:
          ans !== null
            ? optLabel(q.options, ans as number | number[])
            : undefined,
        correctLabel: optLabel(q.options, correctRaw as number | number[]),
        solutionText: q.solutionText,
        solutionImageData: q.solutionImageData,
        options: JSON.stringify(q.options),
      };
    });
    score = Math.max(0, score);
    const total = qs.length * mpq;
    setLoading(true);
    await actor.addResult(
      cu.id,
      at.test.id,
      score,
      total,
      new Date().toISOString(),
      details,
    );
    setLoading(false);
    setActiveTest({
      ...at,
      submitted: true,
      resultDetails: details,
      score,
      total,
    });
  };

  const showPerf = async (testId: string) => {
    if (!actor) return;
    setLoading(true);
    const [tr, results] = await Promise.all([
      actor.getTest(testId),
      actor.getResultsByUserAndTest(cu.id, testId),
    ]);
    setLoading(false);
    if (!tr) return;
    setPerfData({
      test: tr,
      results: results.sort(
        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
      ),
    });
  };

  if (perfData)
    return <PerfOverlay data={perfData} onClose={() => setPerfData(null)} />;

  return (
    <>
      <Loading show={loading} />
      {activeTest && (
        <TestModal
          at={activeTest}
          storageClient={storageClient}
          onClose={() => {
            if (timerRef.current) clearInterval(timerRef.current);
            setActiveTest(null);
          }}
          onSaveAns={(answers) =>
            setActiveTest((prev) => (prev ? { ...prev, answers } : null))
          }
          onSubmit={() => submitTest(activeTest)}
          onNav={(q) =>
            setActiveTest((prev) => (prev ? { ...prev, curQ: q } : null))
          }
          onChangeQ={(curQ) =>
            setActiveTest((prev) => (prev ? { ...prev, curQ } : null))
          }
        />
      )}
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "1rem" }}>
        {/* Header */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "1rem",
            flexWrap: "wrap",
            gap: ".5rem",
          }}
        >
          <h3
            style={{
              fontWeight: 800,
              background: "linear-gradient(135deg,#fff,#a5b4fc)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              backgroundClip: "text",
              margin: 0,
            }}
          >
            <i className="bi bi-mortarboard-fill" /> User Hub
          </h3>
          <div style={{ display: "flex", gap: ".5rem", flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn-gl btn-sm"
              onClick={() => {
                setShowPwBox((s) => !s);
                if (!showPwBox) {
                  setCurPw("");
                  setNewPw("");
                  setCfPw("");
                }
              }}
            >
              <i className="bi bi-key" /> Change Password
            </button>
            <button
              type="button"
              className="btn-gl btn-sm"
              onClick={() => {
                onRefreshMeta();
              }}
            >
              <i className="bi bi-arrow-repeat" />
            </button>
            <button type="button" className="btn-gl btn-sm" onClick={onLogout}>
              Logout
            </button>
          </div>
        </div>

        {showPwBox && (
          <div className="chpw">
            <h6 style={{ marginBottom: ".75rem" }}>
              <i className="bi bi-shield-lock" /> Change Password
            </h6>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(180px,1fr))",
                gap: ".5rem",
              }}
            >
              <PwInput
                id="sc"
                placeholder="Current Password"
                value={curPw}
                onChange={setCurPw}
              />
              <PwInput
                id="sn"
                placeholder="New Password"
                value={newPw}
                onChange={setNewPw}
              />
              <PwInput
                id="sf"
                placeholder="Confirm Password"
                value={cfPw}
                onChange={setCfPw}
              />
            </div>
            <div style={{ display: "flex", gap: ".5rem", marginTop: ".5rem" }}>
              <button
                type="button"
                className="btn-neon btn-sm"
                onClick={doChPw}
              >
                Update
              </button>
              <button
                type="button"
                className="btn-gl btn-sm"
                onClick={() => setShowPwBox(false)}
              >
                Cancel
              </button>
            </div>
            <Msg text={pwMsg} type={pwMsgT} />
          </div>
        )}

        {/* College / Branch / Sem selectors */}
        <div
          className="sec-bd"
          style={{
            marginBottom: "1rem",
            display: "grid",
            gridTemplateColumns: "1fr 1fr 1fr",
            gap: ".5rem",
          }}
        >
          <div>
            <label
              htmlFor="stu-college-select"
              style={{ fontSize: ".8rem", color: "#94a3b8" }}
            >
              College
            </label>
            <select
              id="stu-college-select"
              className="fg"
              value={selCollege}
              onChange={(e) => {
                setSelCollege(e.target.value);
                setSelBr("");
                setSelSm("");
                setCurSub(null);
              }}
            >
              <option value="">-- College --</option>
              {colleges.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="stu-branch-select"
              style={{ fontSize: ".8rem", color: "#94a3b8" }}
            >
              Branch
            </label>
            <select
              id="stu-branch-select"
              className="fg"
              value={selBr}
              onChange={(e) => setSelBr(e.target.value)}
              disabled={!selCollege}
            >
              <option value="">-- Branch --</option>
              {collegeBranches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="stu-sem-select"
              style={{ fontSize: ".8rem", color: "#94a3b8" }}
            >
              Semester
            </label>
            <select
              id="stu-sem-select"
              className="fg"
              value={selSm}
              onChange={(e) => setSelSm(e.target.value)}
            >
              <option value="">-- Semester --</option>
              {semesters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Subject grid or detail */}
        {!curSub ? (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(180px,1fr))",
              gap: "1rem",
            }}
          >
            {!selCollege || !selBr || !selSm ? (
              <div
                style={{
                  gridColumn: "1/-1",
                  textAlign: "center",
                  color: "#94a3b8",
                  padding: "2rem",
                }}
              >
                ✨ Select college, branch &amp; semester
              </div>
            ) : filteredSubs.length === 0 ? (
              <div style={{ gridColumn: "1/-1", color: "#94a3b8" }}>
                📚 No subjects found
              </div>
            ) : (
              filteredSubs.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className="sub-card"
                  style={{ padding: "1rem" }}
                  onClick={() => {
                    setCurSub(s);
                    setStuTab("syllabus");
                  }}
                >
                  <i
                    className="bi bi-journal-bookmark-fill"
                    style={{ fontSize: "1.8rem", color: "#3b82f6" }}
                  />
                  <h6 style={{ marginTop: ".5rem", marginBottom: ".25rem" }}>
                    {s.name}
                  </h6>
                  <p style={{ fontSize: ".8rem", color: "#94a3b8", margin: 0 }}>
                    Tap to explore →
                  </p>
                </button>
              ))
            )}
          </div>
        ) : (
          <SubjectDetail
            actor={actor}
            cu={cu}
            sub={curSub}
            tab={stuTab}
            setTab={setStuTab}
            loading={loading}
            setLoading={setLoading}
            getFileUrl={getFileUrl}
            onBack={() => setCurSub(null)}
            onStartTest={startTest}
            onShowPerf={showPerf}
          />
        )}
      </div>
    </>
  );
}

// ── Subject Detail ────────────────────────────────────────────────────────────
function SubjectDetail({
  actor,
  cu,
  sub,
  tab,
  setTab,
  loading,
  setLoading,
  getFileUrl,
  onBack,
  onStartTest,
  onShowPerf,
}: {
  actor: ReturnType<typeof useActor>["actor"];
  cu: User;
  sub: Subject;
  tab: StuTab;
  setTab: (t: StuTab) => void;
  loading: boolean;
  setLoading: (v: boolean) => void;
  getFileUrl: (id: string) => Promise<string | null>;
  onBack: () => void;
  onStartTest: (id: string) => void;
  onShowPerf: (id: string) => void;
}) {
  const tabs: StuTab[] = ["syllabus", "notes", "pyq", "lab", "video", "tests"];

  return (
    <div>
      <div
        style={{
          display: "flex",
          gap: ".75rem",
          alignItems: "center",
          marginBottom: ".75rem",
          flexWrap: "wrap",
        }}
      >
        <button type="button" className="btn-gl btn-sm" onClick={onBack}>
          <i className="bi bi-arrow-left" /> Back
        </button>
        <h4 style={{ margin: 0, fontWeight: 700 }}>{sub.name}</h4>
      </div>
      <div
        className="nav-bd"
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: ".25rem",
          justifyContent: "center",
          marginBottom: "1rem",
        }}
      >
        {tabs.map((t) => (
          <button
            type="button"
            key={t}
            className={`tech-tab${tab === t ? " active" : ""}`}
            onClick={() => setTab(t)}
          >
            {t.toUpperCase()}
          </button>
        ))}
      </div>
      <SubContent
        actor={actor}
        cu={cu}
        sub={sub}
        tab={tab}
        loading={loading}
        setLoading={setLoading}
        getFileUrl={getFileUrl}
        onStartTest={onStartTest}
        onShowPerf={onShowPerf}
      />
    </div>
  );
}

// ── Subject Content ───────────────────────────────────────────────────────────
function SubContent({
  actor,
  cu,
  sub,
  tab,
  loading: _loading,
  setLoading,
  getFileUrl,
  onStartTest,
  onShowPerf,
}: {
  actor: ReturnType<typeof useActor>["actor"];
  cu: User;
  sub: Subject;
  tab: StuTab;
  loading: boolean;
  setLoading: (v: boolean) => void;
  getFileUrl: (id: string) => Promise<string | null>;
  onStartTest: (id: string) => void;
  onShowPerf: (id: string) => void;
}) {
  const [syllabus, setSyllabus] = useState<Syllabus | null>(null);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [fileUrls, setFileUrls] = useState<Record<string, string>>({});
  const [tests, setTests] = useState<Test[]>([]);
  const [myResults, setMyResults] = useState<TestResult[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [matSearch, setMatSearch] = useState("");
  const [matPage, setMatPage] = useState(1);
  const MAT_PAGE_SIZE = 10;

  // biome-ignore lint/correctness/useExhaustiveDependencies: intentional fetch on tab/sub change
  useEffect(() => {
    setLoaded(false);
    if (!actor) return;
    const fetch = async () => {
      setLoading(true);
      if (tab === "syllabus") {
        const s = await actor.getSyllabus(sub.id);
        setSyllabus(s ?? null);
      } else if (tab === "tests") {
        const [ts, rs] = await Promise.all([
          actor.getTestsBySubject(sub.id),
          actor.getResultsByUser(cu.id),
        ]);
        setTests(ts);
        setMyResults(rs);
      } else {
        const ms = await actor.getMaterialsBySubjectAndCat(sub.id, tab);
        setMaterials(ms);
        setFileUrls({}); // reset URLs when materials change
      }
      setLoading(false);
      setLoaded(true);
    };
    fetch();
  }, [tab, sub.id, actor]);

  // Lazily resolve file URLs only for the currently-visible (paged) materials
  const filteredMats = materials.filter((m) =>
    m.title.toLowerCase().includes(matSearch.toLowerCase()),
  );
  const totalPages = Math.max(
    1,
    Math.ceil(filteredMats.length / MAT_PAGE_SIZE),
  );
  const pagedMats = filteredMats.slice(
    (matPage - 1) * MAT_PAGE_SIZE,
    matPage * MAT_PAGE_SIZE,
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: intentional — load URLs only for visible page
  useEffect(() => {
    if (!pagedMats.length) return;
    const missing = pagedMats.filter((m) => m.blobId && !fileUrls[m.id]);
    if (!missing.length) return;
    Promise.all(
      missing.map(async (m) => {
        const url = await getFileUrl(m.blobId);
        return { id: m.id, url };
      }),
    ).then((results) => {
      setFileUrls((prev) => {
        const next = { ...prev };
        for (const r of results) {
          if (r.url) next[r.id] = r.url;
        }
        return next;
      });
    });
  }, [matPage, matSearch, materials]);

  if (!loaded)
    return (
      <div style={{ color: "#94a3b8", padding: "2rem", textAlign: "center" }}>
        Loading…
      </div>
    );

  if (tab === "syllabus") {
    if (!syllabus || !syllabus.chapters.length)
      return <div className="alert alert-info">No syllabus defined.</div>;
    return (
      <div className="syl-tree">
        {syllabus.chapters.map((ch, ci) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: no stable id available
          <details key={ci}>
            <summary>
              <i className="bi bi-folder-fill" /> {ch.title}
            </summary>
            {ch.topics.map((tp, ti) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: no stable id available
              <div key={ti} style={{ marginLeft: "1rem", marginTop: ".5rem" }}>
                <strong>📌 {tp.title}</strong>
                {tp.subtopics.length > 0 && (
                  <ul style={{ paddingLeft: "1.2rem", marginTop: ".25rem" }}>
                    {tp.subtopics.map((s, si) => (
                      <li
                        // biome-ignore lint/suspicious/noArrayIndexKey: no stable id available
                        key={si}
                        style={{ fontSize: ".85rem", color: "#cbd5e1" }}
                      >
                        {s}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </details>
        ))}
      </div>
    );
  }

  if (tab === "tests") {
    if (!tests.length)
      return <div className="alert alert-secondary">No tests available.</div>;
    return (
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill,minmax(280px,1fr))",
          gap: "1rem",
        }}
      >
        {tests.map((t) => {
          const attempts = myResults
            .filter((r) => r.testId === t.id)
            .sort(
              (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
            );
          const latest = attempts[0];
          return (
            <div key={t.id} className="glass-card" style={{ padding: "1rem" }}>
              <h6 style={{ marginBottom: ".25rem" }}>
                {t.title}
                {attempts.length > 0 && (
                  <span
                    className="badge bg-secondary"
                    style={{ marginLeft: ".5rem" }}
                  >
                    {attempts.length} attempt{attempts.length > 1 ? "s" : ""}
                  </span>
                )}
              </h6>
              <p
                style={{
                  fontSize: ".8rem",
                  color: "#94a3b8",
                  marginBottom: ".5rem",
                }}
              >
                {t.questions.length} questions
                {Number(t.duration) > 0 ? ` | ${Number(t.duration)} min` : ""}
                {t.negMarks > 0 ? ` | −${t.negMarks}/wrong` : ""}
                {t.marksPerQ !== 1 ? ` | ${t.marksPerQ} marks/Q` : ""}
              </p>
              <div style={{ display: "flex", gap: ".5rem", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn-neon btn-sm"
                  onClick={() => onStartTest(t.id)}
                >
                  {latest ? (
                    <>
                      <i className="bi bi-arrow-repeat" /> Retest
                    </>
                  ) : (
                    <>
                      <i className="bi bi-play-fill" /> Take Test
                    </>
                  )}
                </button>
                {latest &&
                  (() => {
                    const pct = Math.round((latest.score / latest.total) * 100);
                    return (
                      <button
                        type="button"
                        className="btn-gl btn-sm"
                        onClick={() => onShowPerf(t.id)}
                      >
                        <i className="bi bi-bar-chart-line" /> My Performance{" "}
                        <span
                          className={`badge ${pct >= 50 ? "bg-success" : "bg-danger"}`}
                          style={{ marginLeft: ".25rem" }}
                        >
                          {pct}%
                        </span>
                      </button>
                    );
                  })()}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  // Materials with search + pagination
  if (!materials.length)
    return (
      <div className="alert alert-secondary">No materials uploaded yet.</div>
    );

  return (
    <div>
      <div
        style={{
          display: "flex",
          gap: ".5rem",
          marginBottom: ".75rem",
          alignItems: "center",
          flexWrap: "wrap",
        }}
      >
        <input
          className="fg"
          style={{ flex: 1, minWidth: 200 }}
          placeholder="🔍 Search materials..."
          value={matSearch}
          onChange={(e) => {
            setMatSearch(e.target.value);
            setMatPage(1);
          }}
        />
        <span
          style={{ fontSize: ".8rem", color: "#94a3b8", whiteSpace: "nowrap" }}
        >
          {filteredMats.length} material{filteredMats.length !== 1 ? "s" : ""}
        </span>
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill,minmax(280px,1fr))",
          gap: "1rem",
        }}
      >
        {pagedMats.map((m) => {
          const url = fileUrls[m.id];
          const ext = m.fileName.split(".").pop()?.toLowerCase() ?? "";
          return (
            <div key={m.id} className="glass-card" style={{ padding: "1rem" }}>
              <h6>
                <i className="bi bi-file-earmark-text" /> {m.title}
              </h6>
              {!m.allowDownload && (
                <span
                  className="badge bg-danger"
                  style={{ display: "block", marginBottom: ".5rem" }}
                >
                  <i className="bi bi-lock-fill" /> Download Disabled
                </span>
              )}
              {url ? (
                <>
                  {ext === "pdf" && <PdfViewer url={url} />}
                  {["jpg", "jpeg", "png", "gif", "webp", "bmp", "svg"].includes(
                    ext,
                  ) && (
                    <img
                      src={url}
                      alt={m.title}
                      style={{
                        maxHeight: 220,
                        width: "100%",
                        objectFit: "contain",
                        borderRadius: ".5rem",
                        marginTop: ".5rem",
                      }}
                    />
                  )}
                  {["mp4", "webm"].includes(ext) && (
                    <video
                      src={url}
                      controls
                      style={{
                        width: "100%",
                        borderRadius: ".5rem",
                        marginTop: ".5rem",
                        maxHeight: 220,
                      }}
                    >
                      <track kind="captions" />
                    </video>
                  )}
                  {["mp3", "wav"].includes(ext) && (
                    // biome-ignore lint/a11y/useMediaCaption: study material audio
                    <audio
                      src={url}
                      controls
                      style={{ width: "100%", marginTop: ".5rem" }}
                    />
                  )}
                  {![
                    "pdf",
                    "jpg",
                    "jpeg",
                    "png",
                    "gif",
                    "webp",
                    "bmp",
                    "svg",
                    "mp4",
                    "webm",
                    "mp3",
                    "wav",
                  ].includes(ext) && (
                    <div
                      style={{
                        textAlign: "center",
                        color: "#94a3b8",
                        padding: "1rem",
                      }}
                    >
                      <i
                        className="bi bi-file-earmark"
                        style={{ fontSize: "2rem", display: "block" }}
                      />
                      No preview for .{ext}
                    </div>
                  )}
                  {m.allowDownload && (
                    <a
                      href={url}
                      download={m.fileName}
                      className="btn-gl btn-sm"
                      style={{ marginTop: ".5rem", display: "inline-block" }}
                    >
                      <i className="bi bi-download" /> Download
                    </a>
                  )}
                </>
              ) : (
                <div
                  style={{
                    color: "#94a3b8",
                    fontSize: ".85rem",
                    marginTop: ".5rem",
                  }}
                >
                  Loading file…
                </div>
              )}
            </div>
          );
        })}
      </div>
      {totalPages > 1 && (
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            gap: ".5rem",
            marginTop: "1rem",
            flexWrap: "wrap",
          }}
        >
          <button
            type="button"
            className="btn-gl btn-sm"
            disabled={matPage <= 1}
            onClick={() => setMatPage((p) => p - 1)}
          >
            ‹ Prev
          </button>
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
            <button
              key={p}
              type="button"
              className="btn-gl btn-sm"
              style={
                p === matPage
                  ? {
                      background: "linear-gradient(90deg,#3b82f6,#a855f7)",
                      color: "#fff",
                      border: "none",
                    }
                  : {}
              }
              onClick={() => setMatPage(p)}
            >
              {p}
            </button>
          ))}
          <button
            type="button"
            className="btn-gl btn-sm"
            disabled={matPage >= totalPages}
            onClick={() => setMatPage((p) => p + 1)}
          >
            Next ›
          </button>
          <span style={{ fontSize: ".8rem", color: "#94a3b8" }}>
            Page {matPage}/{totalPages}
          </span>
        </div>
      )}
    </div>
  );
}

// ── PDF Viewer ────────────────────────────────────────────────────────────────
function PdfViewer({ url }: { url: string }) {
  const [canvas, setCanvas] = useState<string | null>(null);
  const [cur, setCur] = useState(1);
  const [total, setTotal] = useState(1);
  const pdfRef = useRef<unknown>(null);

  useEffect(() => {
    const lib = (window as unknown as Record<string, unknown>)[
      "pdfjs-dist/build/pdf"
    ] as
      | {
          getDocument: (url: string) => { promise: Promise<unknown> };
          GlobalWorkerOptions: { workerSrc: string };
        }
      | undefined;
    if (!lib) return;
    lib.GlobalWorkerOptions.workerSrc =
      "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    lib.getDocument(url).promise.then((pdf: unknown) => {
      pdfRef.current = pdf;
      const p = pdf as { numPages: number };
      setTotal(p.numPages);
      renderPage(pdf, 1);
    });
  }, [url]);

  const renderPage = (pdf: unknown, n: number) => {
    const p = pdf as { getPage: (n: number) => Promise<unknown> };
    p.getPage(n).then((page: unknown) => {
      const pg = page as {
        getViewport: (opts: { scale: number }) => {
          width: number;
          height: number;
        };
        render: (opts: {
          canvasContext: CanvasRenderingContext2D;
          viewport: unknown;
        }) => { promise: Promise<void> };
      };
      const vp = pg.getViewport({ scale: 1.5 });
      const cv = document.createElement("canvas");
      cv.width = vp.width;
      cv.height = vp.height;
      pg.render({
        canvasContext: cv.getContext("2d")!,
        viewport: vp,
      }).promise.then(() => {
        setCanvas(cv.toDataURL());
        setCur(n);
      });
    });
  };

  return (
    <div className="pdf-wrap" style={{ marginTop: ".5rem" }}>
      {canvas ? (
        <img
          src={canvas}
          alt="pdf"
          style={{ maxWidth: "100%", display: "block", margin: "0 auto" }}
        />
      ) : (
        <div style={{ padding: "2rem", color: "#94a3b8" }}>Loading PDF…</div>
      )}
      {total > 1 && (
        <div className="pdf-nav">
          <button
            type="button"
            className="btn-gl btn-sm"
            disabled={cur <= 1}
            onClick={() => {
              if (pdfRef.current) renderPage(pdfRef.current, cur - 1);
            }}
          >
            ‹
          </button>
          <span style={{ fontSize: ".8rem" }}>
            Page {cur}/{total}
          </span>
          <button
            type="button"
            className="btn-gl btn-sm"
            disabled={cur >= total}
            onClick={() => {
              if (pdfRef.current) renderPage(pdfRef.current, cur + 1);
            }}
          >
            ›
          </button>
        </div>
      )}
    </div>
  );
}

// ── Test Modal ────────────────────────────────────────────────────────────────
function TestModal({
  at,
  storageClient,
  onClose,
  onSaveAns,
  onSubmit,
  onNav: _onNav,
  onChangeQ,
}: {
  at: ActiveTest;
  storageClient?: StorageClient | null;
  onClose: () => void;
  onSaveAns: (ans: (number | number[] | null)[]) => void;
  onSubmit: () => void;
  onNav: (q: number) => void;
  onChangeQ: (q: number) => void;
}) {
  const {
    questions,
    answers,
    curQ,
    submitted,
    resultDetails,
    score,
    total,
    test,
  } = at;

  const saveAndNav = (
    newAnswers: (number | number[] | null)[],
    newQ: number,
  ) => {
    onSaveAns(newAnswers);
    onChangeQ(newQ);
  };

  const handleAnswer = (optIdx: number, multi: boolean) => {
    const newAns = [...answers];
    if (multi) {
      const cur = (newAns[curQ] as number[]) ?? [];
      newAns[curQ] = cur.includes(optIdx)
        ? cur.filter((x) => x !== optIdx)
        : [...cur, optIdx];
    } else {
      newAns[curQ] = optIdx;
    }
    onSaveAns(newAns);
  };

  const timerFmt = () => {
    const s = at.timerLeft;
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  };

  const q = questions[curQ];

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,.85)",
        zIndex: 9998,
        overflowY: "auto",
      }}
    >
      <div style={{ maxWidth: 900, margin: "0 auto", padding: "1rem" }}>
        <div className="glass" style={{ padding: "1rem" }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "1rem",
              flexWrap: "wrap",
              gap: ".5rem",
            }}
          >
            <h5 style={{ margin: 0 }}>{test.title}</h5>
            <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
              {Number(test.duration) > 0 && !submitted && (
                <span
                  className={`badge ${at.timerLeft <= 60 ? "bg-danger" : "bg-warning"}`}
                  style={{ fontSize: "1rem" }}
                >
                  ⏱ {timerFmt()}
                </span>
              )}
              <button type="button" className="btn-gl btn-sm" onClick={onClose}>
                ✕ Close
              </button>
            </div>
          </div>

          {!submitted ? (
            <>
              <div className="glass-card" style={{ padding: "1rem" }}>
                <p
                  style={{
                    fontSize: ".8rem",
                    color: "#94a3b8",
                    marginBottom: ".5rem",
                  }}
                >
                  Question {curQ + 1} of {questions.length}
                </p>
                {q.imageData && q.imageData.length > 0 && q.imageData[0] && (
                  <ImageOrFileRef
                    data={q.imageData[0]!}
                    storageClient={storageClient}
                    style={{ marginBottom: ".5rem" }}
                  />
                )}
                <p style={{ fontWeight: 600, marginBottom: ".75rem" }}>
                  {q.text}
                </p>
                {q.multiCorrect && (
                  <small
                    className="badge bg-info"
                    style={{ marginBottom: ".5rem", display: "block" }}
                  >
                    Select all correct answers
                  </small>
                )}
                {q.options.map((opt, oi) => {
                  const isChecked = q.multiCorrect
                    ? ((answers[curQ] as number[] | null) ?? []).includes(oi)
                    : answers[curQ] === oi;
                  return (
                    <div
                      // biome-ignore lint/suspicious/noArrayIndexKey: no stable id available
                      key={oi}
                      className="form-check"
                      style={{ marginBottom: ".5rem" }}
                    >
                      <input
                        type={q.multiCorrect ? "checkbox" : "radio"}
                        id={`tq${curQ}-opt${oi}`}
                        className="form-check-input"
                        name={`tq${curQ}`}
                        checked={isChecked}
                        onChange={() => handleAnswer(oi, q.multiCorrect)}
                      />
                      <label
                        htmlFor={`tq${curQ}-opt${oi}`}
                        className="form-check-label"
                      >
                        {opt.imageData &&
                          opt.imageData.length > 0 &&
                          opt.imageData[0] && (
                            <ImageOrFileRef
                              data={opt.imageData[0]!}
                              storageClient={storageClient}
                              style={{
                                maxHeight: 60,
                                borderRadius: ".3rem",
                                marginRight: ".3rem",
                              }}
                            />
                          )}
                        {opt.text}
                      </label>
                    </div>
                  );
                })}
                <div
                  style={{ display: "flex", gap: ".5rem", marginTop: ".75rem" }}
                >
                  {curQ > 0 && (
                    <button
                      type="button"
                      className="btn-gl btn-sm"
                      onClick={() => saveAndNav(answers, curQ - 1)}
                    >
                      ‹ Prev
                    </button>
                  )}
                  {curQ < questions.length - 1 && (
                    <button
                      type="button"
                      className="btn-neon btn-sm"
                      onClick={() => saveAndNav(answers, curQ + 1)}
                    >
                      Next ›
                    </button>
                  )}
                </div>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  marginTop: "1rem",
                  flexWrap: "wrap",
                  gap: ".5rem",
                  alignItems: "center",
                }}
              >
                <div
                  style={{ display: "flex", flexWrap: "wrap", gap: ".3rem" }}
                >
                  {questions.map((_, i) => {
                    const done =
                      answers[i] !== null &&
                      (Array.isArray(answers[i])
                        ? (answers[i] as number[]).length > 0
                        : true);
                    return (
                      <button
                        // biome-ignore lint/suspicious/noArrayIndexKey: no stable id available
                        key={i}
                        type="button"
                        className={`q-dot${done ? " ans" : ""}${i === curQ ? " cur" : ""}`}
                        onClick={() => saveAndNav(answers, i)}
                      >
                        {i + 1}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  className="btn-neon btn-sm"
                  onClick={onSubmit}
                >
                  Submit Test
                </button>
              </div>
            </>
          ) : (
            <ResultSummary
              details={resultDetails}
              score={score}
              total={total}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function ResultSummary({
  details,
  score,
  total,
}: { details: ResultDetail[]; score: number; total: number }) {
  const pct = total > 0 ? Math.round((score / total) * 100) : 0;
  return (
    <div>
      <div style={{ textAlign: "center", marginBottom: "1.5rem" }}>
        <h4 style={{ color: pct >= 50 ? "#4ade80" : "#f87171" }}>
          {pct >= 50 ? "✅ Passed" : "❌ Failed"}
        </h4>
        <div style={{ fontSize: "2rem", fontWeight: 800 }}>
          {score.toFixed(2)} / {total}
        </div>
        <div style={{ color: "#94a3b8" }}>{pct}%</div>
      </div>
      {details.map((d, i) => {
        const cls = d.sc > 0 ? "correct" : d.sc < 0 ? "wrong" : "skipped";
        // biome-ignore lint/correctness/noUnusedVariables: opts may be used for future display
        const opts: QuestionOption[] = JSON.parse(d.options || "[]");
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: no stable id available
          <div key={i} className={`res-card ${cls}`}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: ".5rem",
              }}
            >
              <strong style={{ fontSize: ".9rem" }}>
                {i + 1}. {d.qText}
              </strong>
              <span
                className={`badge ${d.sc > 0 ? "bg-success" : d.sc < 0 ? "bg-danger" : "bg-secondary"}`}
              >
                {d.sc > 0 ? "✅" : d.sc < 0 ? "❌" : "⬜"}{" "}
                {d.sc >= 0 ? "+" : ""}
                {d.sc.toFixed(2)}
              </span>
            </div>
            {d.answeredLabel ? (
              <div style={{ fontSize: ".8rem", marginTop: ".25rem" }}>
                <span style={{ color: "#60a5fa" }}>✏️ You answered:</span>{" "}
                {d.answeredLabel}
              </div>
            ) : (
              <div
                style={{
                  fontSize: ".8rem",
                  marginTop: ".25rem",
                  color: "#94a3b8",
                }}
              >
                Not answered
              </div>
            )}
            {d.correctLabel && (
              <div style={{ fontSize: ".8rem", marginTop: ".15rem" }}>
                <span style={{ color: "#4ade80" }}>✅ Correct:</span>{" "}
                {d.correctLabel}
              </div>
            )}
            {(d.solutionText || d.solutionImageData) && (
              <div className="sol-box">
                <small style={{ color: "#60a5fa", fontWeight: 600 }}>
                  <i className="bi bi-lightbulb" /> Solution
                </small>
                {d.solutionText && (
                  <div style={{ fontSize: ".85rem", marginTop: ".25rem" }}>
                    {d.solutionText}
                  </div>
                )}
                {d.solutionImageData && (
                  <img
                    src={d.solutionImageData}
                    style={{
                      maxHeight: 180,
                      borderRadius: ".3rem",
                      marginTop: ".3rem",
                    }}
                    alt="solution"
                  />
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ── Performance Overlay ───────────────────────────────────────────────────────
function PerfOverlay({
  data,
  onClose,
}: { data: { test: Test; results: TestResult[] }; onClose: () => void }) {
  const { test, results } = data;
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,.88)",
        zIndex: 10000,
        overflowY: "auto",
      }}
    >
      <div style={{ maxWidth: 900, margin: "0 auto", padding: "1rem" }}>
        <div className="glass" style={{ padding: "1rem" }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "1rem",
            }}
          >
            <h5 style={{ margin: 0 }}>
              <i className="bi bi-bar-chart-line-fill" /> Performance:{" "}
              {test.title}
            </h5>
            <button type="button" className="btn-gl btn-sm" onClick={onClose}>
              ✕ Close
            </button>
          </div>
          {results.map((r, ai) => {
            const pct = r.total > 0 ? Math.round((r.score / r.total) * 100) : 0;
            return (
              <div
                key={r.id}
                className="glass-card"
                style={{ padding: "1rem", marginBottom: "1.5rem" }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: "1rem",
                    flexWrap: "wrap",
                    gap: ".5rem",
                  }}
                >
                  <div>
                    <span style={{ fontWeight: 600 }}>
                      Attempt {results.length - ai}
                    </span>
                    <span
                      style={{
                        color: "#94a3b8",
                        fontSize: ".8rem",
                        marginLeft: ".5rem",
                      }}
                    >
                      {new Date(r.date).toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span
                      style={{
                        fontSize: "1.2rem",
                        fontWeight: 800,
                        color: pct >= 50 ? "#4ade80" : "#f87171",
                      }}
                    >
                      {r.score.toFixed(2)} / {r.total}
                    </span>
                    <span
                      className={`badge ${pct >= 50 ? "bg-success" : "bg-danger"}`}
                      style={{ marginLeft: ".5rem" }}
                    >
                      {pct}%
                    </span>
                  </div>
                </div>
                {r.details.map((d, qi) => {
                  const cls =
                    d.sc > 0 ? "correct" : d.sc < 0 ? "wrong" : "skipped";
                  const opts: QuestionOption[] = JSON.parse(d.options || "[]");
                  const corrIdxs: number | number[] = JSON.parse(
                    d.correctIdxs || "0",
                  );
                  const ansIdxs: number | number[] | null = d.answeredIdxs
                    ? JSON.parse(d.answeredIdxs)
                    : null;
                  return (
                    // biome-ignore lint/suspicious/noArrayIndexKey: no stable id available
                    <div key={qi} className={`res-card ${cls}`}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          gap: ".5rem",
                        }}
                      >
                        <strong style={{ fontSize: ".9rem" }}>
                          {qi + 1}. {d.qText}
                        </strong>
                        <span
                          className={`badge ${d.sc > 0 ? "bg-success" : d.sc < 0 ? "bg-danger" : "bg-secondary"}`}
                        >
                          {d.sc > 0 ? "✅" : d.sc < 0 ? "❌" : "⬜"}{" "}
                          {d.sc >= 0 ? "+" : ""}
                          {d.sc.toFixed(2)}
                        </span>
                      </div>
                      {opts.length > 0 && (
                        <div style={{ marginTop: ".5rem" }}>
                          {opts.map((opt, oi) => {
                            const corrArr = Array.isArray(corrIdxs)
                              ? corrIdxs
                              : [corrIdxs];
                            const ansArr =
                              ansIdxs !== null
                                ? Array.isArray(ansIdxs)
                                  ? ansIdxs
                                  : [ansIdxs]
                                : [];
                            const isCorrect = corrArr.includes(oi);
                            const isMarked = ansArr.includes(oi);
                            return (
                              <div
                                // biome-ignore lint/suspicious/noArrayIndexKey: no stable id available
                                key={oi}
                                style={{
                                  display: "flex",
                                  alignItems: "flex-start",
                                  gap: ".5rem",
                                  fontSize: ".85rem",
                                  marginBottom: ".25rem",
                                  padding: ".25rem .5rem",
                                  borderRadius: ".3rem",
                                  background: isCorrect
                                    ? "rgba(34,197,94,.12)"
                                    : isMarked
                                      ? "rgba(239,68,68,.12)"
                                      : "rgba(0,0,0,.1)",
                                }}
                              >
                                <span
                                  style={{
                                    minWidth: "1.2rem",
                                    fontWeight: 600,
                                  }}
                                >
                                  {String.fromCharCode(65 + oi)}.
                                </span>
                                <span style={{ flex: 1 }}>
                                  {opt.imageData &&
                                    opt.imageData.length > 0 &&
                                    opt.imageData[0] && (
                                      <img
                                        src={opt.imageData[0]!}
                                        style={{
                                          maxHeight: 50,
                                          borderRadius: ".3rem",
                                          marginRight: ".3rem",
                                        }}
                                        alt=""
                                      />
                                    )}
                                  {opt.text}
                                </span>
                                {isCorrect && isMarked && (
                                  <span className="badge bg-success">
                                    ✓ Correct & Marked
                                  </span>
                                )}
                                {isCorrect && !isMarked && (
                                  <span className="badge bg-success">
                                    ✓ Correct Answer
                                  </span>
                                )}
                                {!isCorrect && isMarked && (
                                  <span className="badge bg-danger">
                                    ✗ Your Answer
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                      {(d.solutionText || d.solutionImageData) && (
                        <div className="sol-box">
                          <small style={{ color: "#60a5fa", fontWeight: 600 }}>
                            <i className="bi bi-lightbulb" /> Solution
                          </small>
                          {d.solutionText && (
                            <div
                              style={{
                                fontSize: ".85rem",
                                marginTop: ".25rem",
                              }}
                            >
                              {d.solutionText}
                            </div>
                          )}
                          {d.solutionImageData && (
                            <img
                              src={d.solutionImageData}
                              style={{
                                maxHeight: 200,
                                borderRadius: ".3rem",
                                marginTop: ".3rem",
                              }}
                              alt="solution"
                            />
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// OWNER PAGE
// ══════════════════════════════════════════════════════════════════════════════
function OwnerPage({
  actor,
  cu,
  branches,
  semesters,
  subjects,
  colleges,
  loading,
  setLoading,
  getFileUrl,
  storageClient,
  onLogout,
  onRefreshMeta,
}: {
  actor: ReturnType<typeof useActor>["actor"];
  cu: User;
  branches: Branch[];
  semesters: Semester[];
  subjects: Subject[];
  colleges: College[];
  loading: boolean;
  setLoading: (v: boolean) => void;
  getFileUrl: (id: string) => Promise<string | null>;
  storageClient: StorageClient | null;
  onLogout: () => void;
  onRefreshMeta: () => void;
}) {
  type OwnerTab =
    | "teachers"
    | "colleges"
    | "branches"
    | "semesters"
    | "subjects"
    | "syllabus"
    | "upload"
    | "manage"
    | "tests"
    | "students"
    | "results";
  const [tab, setTab] = useState<OwnerTab>("teachers");
  const [pendingTeachers, setPendingTeachers] = useState<PendingTeacher[]>([]);
  const [activeTeachers, setActiveTeachers] = useState<User[]>([]);
  const [ownerSelCollege, setOwnerSelCollege] = useState("");
  const [msg, setMsg] = useState("");
  const [msgType, setMsgType] = useState("danger");
  const [showPwBox, setShowPwBox] = useState(false);
  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [cfPw, setCfPw] = useState("");
  const [pwMsg, setPwMsg] = useState("");
  const [pwMsgT, setPwMsgT] = useState("danger");

  const showMsg = (m: string, t = "danger") => {
    setMsg(m);
    setMsgType(t);
    setTimeout(() => setMsg(""), 3500);
  };

  const loadTeachers = useCallback(async () => {
    if (!actor) return;
    const [pending, teachers] = await Promise.all([
      actor.getPendingTeachers(),
      actor.getTeachers(),
    ]);
    setPendingTeachers(pending);
    setActiveTeachers(teachers);
  }, [actor]);

  useEffect(() => {
    if (tab === "teachers") loadTeachers();
  }, [tab, loadTeachers]);

  const doApprove = async (id: string) => {
    if (!actor) return;
    setLoading(true);
    try {
      const r = await actor.approveTeacher(id);
      showMsg(r.msg, r.ok ? "success" : "danger");
      await loadTeachers();
    } catch (e) {
      showMsg(String(e));
    } finally {
      setLoading(false);
    }
  };

  const doReject = async (id: string) => {
    if (!actor) return;
    if (!window.confirm("Reject this teacher registration?")) return;
    setLoading(true);
    try {
      const r = await actor.rejectTeacher(id);
      showMsg(r.msg, r.ok ? "success" : "danger");
      await loadTeachers();
    } catch (e) {
      showMsg(String(e));
    } finally {
      setLoading(false);
    }
  };

  const doDeleteTeacher = async (id: string, name: string) => {
    if (!actor) return;
    if (!window.confirm(`Delete admin "${name}"?`)) return;
    setLoading(true);
    try {
      await actor.deleteTeacher(id);
      showMsg("Admin deleted", "success");
      await loadTeachers();
    } catch (e) {
      showMsg(String(e));
    } finally {
      setLoading(false);
    }
  };

  const doBlockTeacher = async (id: string) => {
    if (!actor) return;
    setLoading(true);
    try {
      await actor.blockTeacher(id);
      showMsg("Admin blocked", "success");
      await loadTeachers();
    } catch (e) {
      showMsg(String(e));
    } finally {
      setLoading(false);
    }
  };

  const doUnblockTeacher = async (id: string) => {
    if (!actor) return;
    setLoading(true);
    try {
      await actor.unblockTeacher(id);
      showMsg("Admin unblocked", "success");
      await loadTeachers();
    } catch (e) {
      showMsg(String(e));
    } finally {
      setLoading(false);
    }
  };

  const doChPw = async () => {
    if (!actor) return;
    if (!curPw || !newPw || !cfPw) {
      setPwMsg("Fill all fields");
      setPwMsgT("warning");
      return;
    }
    if (newPw !== cfPw) {
      setPwMsg("Passwords do not match");
      setPwMsgT("danger");
      return;
    }
    if (newPw.length < 4) {
      setPwMsg("Min 4 characters");
      setPwMsgT("warning");
      return;
    }
    setLoading(true);
    try {
      const r = await actor.changePassword(cu.id, curPw, newPw);
      if (!r.ok) {
        setPwMsg(r.msg);
        setPwMsgT("danger");
        return;
      }
      setPwMsg("Password updated!");
      setPwMsgT("success");
      setTimeout(() => setShowPwBox(false), 1600);
    } catch (e) {
      setPwMsg(String(e));
      setPwMsgT("danger");
    } finally {
      setLoading(false);
    }
  };

  const ownerTabs: { key: OwnerTab; label: string }[] = [
    { key: "teachers", label: "👑 Admins" },
    { key: "colleges", label: "🏫 Colleges" },
    { key: "branches", label: "🏛 Branches" },
    { key: "semesters", label: "📅 Semesters" },
    { key: "subjects", label: "📚 Subjects" },
    { key: "syllabus", label: "📖 Syllabus" },
    { key: "upload", label: "⬆ Upload" },
    { key: "manage", label: "📁 Manage" },
    { key: "tests", label: "✏ Tests" },
    { key: "students", label: "👥 Users" },
    { key: "results", label: "📊 Results" },
  ];

  return (
    <>
      <Loading show={loading} />
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "1rem" }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "1rem",
            flexWrap: "wrap",
            gap: ".5rem",
          }}
        >
          <h3
            style={{
              fontWeight: 800,
              background: "linear-gradient(135deg,#f59e0b,#d97706)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              backgroundClip: "text",
              margin: 0,
            }}
          >
            👑 Super Admin Dashboard
          </h3>
          <div
            style={{
              display: "flex",
              gap: ".5rem",
              alignItems: "center",
              flexWrap: "wrap",
            }}
          >
            <span style={{ fontSize: ".8rem", color: "#94a3b8" }}>
              Logged in as{" "}
              <strong style={{ color: "#fbbf24" }}>{cu.username}</strong>
            </span>
            <button
              type="button"
              className="btn-gl"
              style={{ fontSize: ".75rem", padding: ".3rem .75rem" }}
              onClick={onRefreshMeta}
            >
              <i className="bi bi-arrow-repeat" />
            </button>
            <button
              type="button"
              className="btn-gl"
              style={{ fontSize: ".75rem", padding: ".3rem .75rem" }}
              onClick={() => setShowPwBox(!showPwBox)}
            >
              🔑 Change Password
            </button>
            <button
              type="button"
              className="btn-gl"
              style={{ fontSize: ".75rem", padding: ".3rem .75rem" }}
              onClick={onLogout}
            >
              Logout
            </button>
          </div>
        </div>

        {showPwBox && (
          <div
            className="glass"
            style={{ padding: "1rem", marginBottom: "1rem", maxWidth: 380 }}
          >
            <h6 style={{ color: "#e2e8f0" }}>Change Password</h6>
            <PwInput
              id="cpw_ow"
              placeholder="Current password"
              value={curPw}
              onChange={setCurPw}
            />
            <div style={{ marginTop: ".4rem" }}>
              <PwInput
                id="npw_ow"
                placeholder="New password"
                value={newPw}
                onChange={setNewPw}
              />
            </div>
            <div style={{ marginTop: ".4rem", marginBottom: ".6rem" }}>
              <PwInput
                id="cfpw_ow"
                placeholder="Confirm new password"
                value={cfPw}
                onChange={setCfPw}
              />
            </div>
            <button
              type="button"
              className="btn-neon"
              style={{ fontSize: ".8rem" }}
              onClick={doChPw}
            >
              Update
            </button>
            {pwMsg && (
              <div
                className={`alert alert-${pwMsgT} mt-2`}
                style={{ fontSize: ".8rem" }}
              >
                {pwMsg}
              </div>
            )}
          </div>
        )}

        <Msg text={msg} type={msgType} />

        <div
          className="nav-bd"
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: ".25rem",
            justifyContent: "center",
            marginBottom: "1rem",
          }}
        >
          {ownerTabs.map((t) => (
            <button
              key={t.key}
              type="button"
              className={`tech-tab${tab === t.key ? " active" : ""}`}
              onClick={() => setTab(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* ADMIN MANAGEMENT TAB */}
        {tab === "teachers" && (
          <div>
            {/* Pending approvals */}
            <div
              className="glass"
              style={{ padding: "1.25rem", marginBottom: "1.5rem" }}
            >
              <h5 style={{ color: "#fbbf24", marginBottom: "1rem" }}>
                ⏳ Pending Admin Approvals ({pendingTeachers.length})
              </h5>
              {pendingTeachers.length === 0 ? (
                <p style={{ color: "#64748b", fontSize: ".85rem" }}>
                  No pending approvals.
                </p>
              ) : (
                <div style={{ overflowX: "auto" }}>
                  <table
                    style={{
                      width: "100%",
                      borderCollapse: "collapse",
                      fontSize: ".85rem",
                    }}
                  >
                    <thead>
                      <tr style={{ borderBottom: "1px solid #334155" }}>
                        <th
                          style={{
                            padding: ".5rem",
                            textAlign: "left",
                            color: "#94a3b8",
                          }}
                        >
                          Username
                        </th>
                        <th
                          style={{
                            padding: ".5rem",
                            textAlign: "left",
                            color: "#94a3b8",
                          }}
                        >
                          Phone
                        </th>
                        <th
                          style={{
                            padding: ".5rem",
                            textAlign: "center",
                            color: "#94a3b8",
                          }}
                        >
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {pendingTeachers.map((pt) => (
                        <tr
                          key={pt.id}
                          style={{ borderBottom: "1px solid #1e293b" }}
                        >
                          <td style={{ padding: ".5rem", color: "#e2e8f0" }}>
                            {pt.username}
                          </td>
                          <td style={{ padding: ".5rem", color: "#94a3b8" }}>
                            {pt.phone ?? "—"}
                          </td>
                          <td style={{ padding: ".5rem", textAlign: "center" }}>
                            <button
                              type="button"
                              className="btn-neon"
                              style={{
                                fontSize: ".75rem",
                                padding: ".25rem .6rem",
                                marginRight: ".4rem",
                              }}
                              onClick={() => doApprove(pt.id)}
                            >
                              ✓ Approve
                            </button>
                            <button
                              type="button"
                              style={{
                                fontSize: ".75rem",
                                padding: ".25rem .6rem",
                                background: "rgba(239,68,68,.15)",
                                border: "1px solid rgba(239,68,68,.4)",
                                borderRadius: ".375rem",
                                color: "#f87171",
                                cursor: "pointer",
                              }}
                              onClick={() => doReject(pt.id)}
                            >
                              ✕ Reject
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Active admins */}
            <div className="glass" style={{ padding: "1.25rem" }}>
              <h5 style={{ color: "#86efac", marginBottom: "1rem" }}>
                ✅ Active Admins ({activeTeachers.length})
              </h5>
              {activeTeachers.length === 0 ? (
                <p style={{ color: "#64748b", fontSize: ".85rem" }}>
                  No active admins yet.
                </p>
              ) : (
                <div style={{ overflowX: "auto" }}>
                  <table
                    style={{
                      width: "100%",
                      borderCollapse: "collapse",
                      fontSize: ".85rem",
                    }}
                  >
                    <thead>
                      <tr style={{ borderBottom: "1px solid #334155" }}>
                        <th
                          style={{
                            padding: ".5rem",
                            textAlign: "left",
                            color: "#94a3b8",
                          }}
                        >
                          Username
                        </th>
                        <th
                          style={{
                            padding: ".5rem",
                            textAlign: "left",
                            color: "#94a3b8",
                          }}
                        >
                          Phone
                        </th>
                        <th
                          style={{
                            padding: ".5rem",
                            textAlign: "left",
                            color: "#94a3b8",
                          }}
                        >
                          Status
                        </th>
                        <th
                          style={{
                            padding: ".5rem",
                            textAlign: "center",
                            color: "#94a3b8",
                          }}
                        >
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeTeachers.map((t) => (
                        <tr
                          key={t.id}
                          style={{ borderBottom: "1px solid #1e293b" }}
                        >
                          <td style={{ padding: ".5rem", color: "#e2e8f0" }}>
                            {t.username}
                          </td>
                          <td style={{ padding: ".5rem", color: "#94a3b8" }}>
                            {t.phone ?? "—"}
                          </td>
                          <td style={{ padding: ".5rem" }}>
                            {t.banned ? (
                              <span className="badge bg-danger">Blocked</span>
                            ) : (
                              <span className="badge bg-success">Active</span>
                            )}
                          </td>
                          <td style={{ padding: ".5rem", textAlign: "center" }}>
                            <div
                              style={{
                                display: "flex",
                                gap: ".3rem",
                                justifyContent: "center",
                              }}
                            >
                              {t.banned ? (
                                <button
                                  type="button"
                                  style={{
                                    fontSize: ".75rem",
                                    padding: ".25rem .6rem",
                                    background: "rgba(34,197,94,.15)",
                                    border: "1px solid rgba(34,197,94,.4)",
                                    borderRadius: ".375rem",
                                    color: "#86efac",
                                    cursor: "pointer",
                                  }}
                                  onClick={() => doUnblockTeacher(t.id)}
                                >
                                  ✓ Unblock
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  style={{
                                    fontSize: ".75rem",
                                    padding: ".25rem .6rem",
                                    background: "rgba(234,179,8,.15)",
                                    border: "1px solid rgba(234,179,8,.4)",
                                    borderRadius: ".375rem",
                                    color: "#fde68a",
                                    cursor: "pointer",
                                  }}
                                  onClick={() => doBlockTeacher(t.id)}
                                >
                                  🚫 Block
                                </button>
                              )}
                              <button
                                type="button"
                                style={{
                                  fontSize: ".75rem",
                                  padding: ".25rem .6rem",
                                  background: "rgba(239,68,68,.15)",
                                  border: "1px solid rgba(239,68,68,.4)",
                                  borderRadius: ".375rem",
                                  color: "#f87171",
                                  cursor: "pointer",
                                }}
                                onClick={() =>
                                  doDeleteTeacher(t.id, t.username)
                                }
                              >
                                🗑 Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Reuse Admin tabs for content management */}
        {tab !== "teachers" && (
          <AdminTabContent
            tab={tab as AdmTab}
            actor={actor}
            cu={cu}
            branches={branches}
            semesters={semesters}
            subjects={subjects}
            colleges={colleges}
            selCollege={ownerSelCollege}
            onSelCollegeChange={setOwnerSelCollege}
            loading={loading}
            setLoading={setLoading}
            getFileUrl={getFileUrl}
            storageClient={storageClient}
            onRefreshMeta={onRefreshMeta}
          />
        )}
      </div>
    </>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// ADMIN PAGE
// ══════════════════════════════════════════════════════════════════════════════
function AdminPage({
  actor,
  cu,
  branches,
  semesters,
  subjects,
  colleges,
  loading,
  setLoading,
  getFileUrl: _getFileUrl2,
  storageClient,
  onLogout,
  onRefreshMeta,
}: {
  actor: ReturnType<typeof useActor>["actor"];
  cu: User;
  branches: Branch[];
  semesters: Semester[];
  subjects: Subject[];
  colleges: College[];
  loading: boolean;
  setLoading: (v: boolean) => void;
  getFileUrl: (id: string) => Promise<string | null>;
  storageClient: StorageClient | null;
  onLogout: () => void;
  onRefreshMeta: () => void;
}) {
  const [tab, setTab] = useState<AdmTab>("branches");
  const [admSelCollege, setAdmSelCollege] = useState("");
  const [showPwBox, setShowPwBox] = useState(false);
  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [cfPw, setCfPw] = useState("");
  const [pwMsg, setPwMsg] = useState("");
  const [pwMsgT, setPwMsgT] = useState("danger");

  const showMsg = (m: string, t = "danger") => {
    setPwMsg(m);
    setPwMsgT(t);
    setTimeout(() => setPwMsg(""), 3500);
  };

  const doChPw = async () => {
    if (!actor) return;
    if (!curPw || !newPw || !cfPw) {
      showMsg("Fill all fields", "warning");
      return;
    }
    if (newPw !== cfPw) {
      showMsg("Passwords do not match");
      return;
    }
    if (newPw.length < 4) {
      showMsg("Min 4 characters", "warning");
      return;
    }
    setLoading(true);
    try {
      const r = await actor.changePassword(cu.id, curPw, newPw);
      if (!r.ok) {
        showMsg(r.msg);
        return;
      }
      showMsg("Password updated!", "success");
      setTimeout(() => setShowPwBox(false), 1600);
    } catch (e) {
      showMsg(String(e));
    } finally {
      setLoading(false);
    }
  };

  const admTabs: { key: AdmTab; label: string }[] = [
    { key: "colleges", label: "🏫 Colleges" },
    { key: "branches", label: "🏛 Branches" },
    { key: "semesters", label: "📅 Semesters" },
    { key: "subjects", label: "📚 Subjects" },
    { key: "syllabus", label: "📖 Syllabus" },
    { key: "upload", label: "👤 Upload" },
    { key: "manage", label: "📁 Manage" },
    { key: "tests", label: "✏ Tests" },
    { key: "students", label: "👥 Users" },
    { key: "results", label: "📊 Results" },
  ];

  return (
    <>
      <Loading show={loading} />
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "1rem" }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "1rem",
            flexWrap: "wrap",
            gap: ".5rem",
          }}
        >
          <h3
            style={{
              fontWeight: 800,
              background: "linear-gradient(135deg,#f97316,#ec4899)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              backgroundClip: "text",
              margin: 0,
            }}
          >
            <i className="bi bi-shield-lock-fill" /> Admin Console
          </h3>
          <div style={{ display: "flex", gap: ".5rem" }}>
            <button
              type="button"
              className="btn-gl btn-sm"
              onClick={() => {
                setShowPwBox((s) => !s);
                if (!showPwBox) {
                  setCurPw("");
                  setNewPw("");
                  setCfPw("");
                }
              }}
            >
              <i className="bi bi-key" /> Change Password
            </button>
            <button
              type="button"
              className="btn-gl btn-sm"
              onClick={onRefreshMeta}
            >
              <i className="bi bi-arrow-repeat" />
            </button>
            <button type="button" className="btn-gl btn-sm" onClick={onLogout}>
              Logout
            </button>
          </div>
        </div>

        {showPwBox && (
          <div className="chpw">
            <h6 style={{ marginBottom: ".75rem" }}>
              <i className="bi bi-shield-lock" /> Change Admin Password
            </h6>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))",
                gap: ".5rem",
              }}
            >
              <PwInput
                id="ac"
                placeholder="Current Password"
                value={curPw}
                onChange={setCurPw}
              />
              <PwInput
                id="an"
                placeholder="New Password"
                value={newPw}
                onChange={setNewPw}
              />
              <PwInput
                id="af"
                placeholder="Confirm Password"
                value={cfPw}
                onChange={setCfPw}
              />
            </div>
            <div style={{ display: "flex", gap: ".5rem", marginTop: ".5rem" }}>
              <button
                type="button"
                className="btn-neon btn-sm"
                onClick={doChPw}
              >
                Update
              </button>
              <button
                type="button"
                className="btn-gl btn-sm"
                onClick={() => setShowPwBox(false)}
              >
                Cancel
              </button>
            </div>
            <Msg text={pwMsg} type={pwMsgT} />
          </div>
        )}

        <div
          className="nav-bd"
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: ".25rem",
            justifyContent: "center",
            marginBottom: "1rem",
          }}
        >
          {admTabs.map((t) => (
            <button
              type="button"
              key={t.key}
              className={`tech-tab${tab === t.key ? " active" : ""}`}
              onClick={() => setTab(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "branches" && (
          <BranchesTab
            actor={actor}
            branches={branches}
            colleges={colleges}
            selCollege={admSelCollege}
            onSelCollegeChange={setAdmSelCollege}
            setLoading={setLoading}
            onRefresh={onRefreshMeta}
          />
        )}
        {tab === "colleges" && (
          <CollegesTab
            actor={actor}
            colleges={colleges}
            setLoading={setLoading}
            onRefresh={onRefreshMeta}
          />
        )}
        {tab === "semesters" && (
          <SemestersTab
            actor={actor}
            semesters={semesters}
            setLoading={setLoading}
            onRefresh={onRefreshMeta}
          />
        )}
        {tab === "subjects" && (
          <SubjectsTab
            actor={actor}
            branches={branches}
            semesters={semesters}
            subjects={subjects}
            colleges={colleges}
            setLoading={setLoading}
            onRefresh={onRefreshMeta}
          />
        )}
        {tab === "syllabus" && (
          <SyllabusTab
            actor={actor}
            branches={branches}
            semesters={semesters}
            subjects={subjects}
            colleges={colleges}
            setLoading={setLoading}
          />
        )}
        {tab === "upload" && (
          <UploadTab
            actor={actor}
            branches={branches}
            semesters={semesters}
            subjects={subjects}
            colleges={colleges}
            setLoading={setLoading}
            storageClient={storageClient}
          />
        )}
        {tab === "manage" && (
          <ManageTab
            actor={actor}
            branches={branches}
            semesters={semesters}
            subjects={subjects}
            colleges={colleges}
            setLoading={setLoading}
          />
        )}
        {tab === "tests" && (
          <TestsTab
            actor={actor}
            branches={branches}
            semesters={semesters}
            subjects={subjects}
            colleges={colleges}
            setLoading={setLoading}
            storageClient={storageClient}
          />
        )}
        {tab === "students" && (
          <StudentsTab actor={actor} setLoading={setLoading} />
        )}
        {tab === "results" && (
          <ResultsTab
            actor={actor}
            branches={branches}
            semesters={semesters}
            subjects={subjects}
            setLoading={setLoading}
          />
        )}
      </div>
    </>
  );
}

// ── AdminTabContent — shared between AdminPage and OwnerPage ─────────────────
function AdminTabContent({
  tab,
  actor,
  cu: _cu,
  branches,
  semesters,
  subjects,
  colleges,
  selCollege = "",
  onSelCollegeChange,
  loading: _loading,
  setLoading,
  getFileUrl: _getFileUrl,
  storageClient,
  onRefreshMeta,
}: {
  tab: AdmTab;
  actor: ReturnType<typeof useActor>["actor"];
  cu: User;
  branches: Branch[];
  semesters: Semester[];
  subjects: Subject[];
  colleges: College[];
  selCollege?: string;
  onSelCollegeChange?: (v: string) => void;
  loading: boolean;
  setLoading: (v: boolean) => void;
  getFileUrl: (id: string) => Promise<string | null>;
  storageClient: StorageClient | null;
  onRefreshMeta: () => void;
}) {
  return (
    <>
      {tab === "colleges" && (
        <CollegesTab
          actor={actor}
          colleges={colleges}
          setLoading={setLoading}
          onRefresh={onRefreshMeta}
        />
      )}
      {tab === "branches" && (
        <BranchesTab
          actor={actor}
          branches={branches}
          colleges={colleges}
          selCollege={selCollege}
          onSelCollegeChange={onSelCollegeChange}
          setLoading={setLoading}
          onRefresh={onRefreshMeta}
        />
      )}
      {tab === "semesters" && (
        <SemestersTab
          actor={actor}
          semesters={semesters}
          setLoading={setLoading}
          onRefresh={onRefreshMeta}
        />
      )}
      {tab === "subjects" && (
        <SubjectsTab
          actor={actor}
          branches={branches}
          semesters={semesters}
          subjects={subjects}
          colleges={colleges}
          setLoading={setLoading}
          onRefresh={onRefreshMeta}
        />
      )}
      {tab === "syllabus" && (
        <SyllabusTab
          actor={actor}
          branches={branches}
          semesters={semesters}
          subjects={subjects}
          colleges={colleges}
          setLoading={setLoading}
        />
      )}
      {tab === "upload" && (
        <UploadTab
          actor={actor}
          branches={branches}
          semesters={semesters}
          subjects={subjects}
          colleges={colleges}
          setLoading={setLoading}
          storageClient={storageClient}
        />
      )}
      {tab === "manage" && (
        <ManageTab
          actor={actor}
          branches={branches}
          semesters={semesters}
          subjects={subjects}
          colleges={colleges}
          setLoading={setLoading}
        />
      )}
      {tab === "tests" && (
        <TestsTab
          actor={actor}
          branches={branches}
          semesters={semesters}
          subjects={subjects}
          colleges={colleges}
          setLoading={setLoading}
          storageClient={storageClient}
        />
      )}
      {tab === "students" && (
        <StudentsTab actor={actor} setLoading={setLoading} />
      )}
      {tab === "results" && (
        <ResultsTab
          actor={actor}
          branches={branches}
          semesters={semesters}
          subjects={subjects}
          setLoading={setLoading}
        />
      )}
    </>
  );
}

// ── Colleges Tab ─────────────────────────────────────────────────────────────
function CollegesTab({
  actor,
  colleges,
  setLoading,
  onRefresh,
}: {
  actor: ReturnType<typeof useActor>["actor"];
  colleges: College[];
  setLoading: (v: boolean) => void;
  onRefresh: () => void;
}) {
  const [name, setName] = useState("");
  const add = async () => {
    if (!actor || !name.trim()) return;
    setLoading(true);
    await actor.addCollege(name.trim());
    setLoading(false);
    setName("");
    onRefresh();
  };
  const del = async (id: string) => {
    if (!actor) return;
    if (
      !window.confirm(
        "Delete this college? All branches under it may be affected.",
      )
    )
      return;
    setLoading(true);
    await actor.deleteCollege(id);
    setLoading(false);
    onRefresh();
  };
  const edit = async (id: string, old: string) => {
    const n = window.prompt("New name", old);
    if (!n || !actor) return;
    setLoading(true);
    await actor.updateCollege(id, n);
    setLoading(false);
    onRefresh();
  };
  return (
    <div className="glass-card cp" style={{ padding: "1.25rem" }}>
      <h5 style={{ marginBottom: ".75rem" }}>🏫 Colleges</h5>
      {colleges.map((c) => (
        <div
          key={c.id}
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            background: "rgba(0,0,0,.3)",
            padding: ".4rem .8rem",
            borderRadius: ".5rem",
            marginBottom: ".4rem",
          }}
        >
          <span>{c.name}</span>
          <div style={{ display: "flex", gap: ".3rem" }}>
            <button
              type="button"
              className="btn btn-sm btn-outline-primary"
              onClick={() => edit(c.id, c.name)}
            >
              Edit
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline-danger"
              onClick={() => del(c.id)}
            >
              Del
            </button>
          </div>
        </div>
      ))}
      <div style={{ display: "flex", gap: ".5rem", marginTop: ".5rem" }}>
        <input
          className="fg"
          placeholder="College name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button type="button" className="btn-neon btn-sm" onClick={add}>
          Add
        </button>
      </div>
    </div>
  );
}

// ── Branches Tab ──────────────────────────────────────────────────────────────
function BranchesTab({
  actor,
  branches,
  colleges,
  selCollege = "",
  onSelCollegeChange,
  setLoading,
  onRefresh,
}: {
  actor: ReturnType<typeof useActor>["actor"];
  branches: Branch[];
  colleges: College[];
  selCollege?: string;
  onSelCollegeChange?: (v: string) => void;
  setLoading: (v: boolean) => void;
  onRefresh: () => void;
}) {
  const [name, setName] = useState("");
  const [localSelCollege, setLocalSelCollege] = useState(selCollege);
  const activeSelCollege = onSelCollegeChange ? selCollege : localSelCollege;
  const setActiveSelCollege = onSelCollegeChange ?? setLocalSelCollege;
  const filteredBranches = activeSelCollege
    ? branches.filter((b) => b.collegeId === activeSelCollege)
    : branches;
  const add = async () => {
    if (!actor || !name.trim() || !activeSelCollege) return;
    setLoading(true);
    await actor.addBranch(name.trim(), activeSelCollege);
    setLoading(false);
    setName("");
    onRefresh();
  };
  const del = async (id: string) => {
    if (!actor) return;
    setLoading(true);
    await actor.deleteBranch(id);
    setLoading(false);
    onRefresh();
  };
  const edit = async (id: string, old: string) => {
    const n = window.prompt("New name", old);
    if (!n || !actor) return;
    setLoading(true);
    await actor.updateBranch(id, n);
    setLoading(false);
    onRefresh();
  };
  return (
    <div className="glass-card cp" style={{ padding: "1.25rem" }}>
      <h5 style={{ marginBottom: ".75rem" }}>Branches</h5>
      <div style={{ marginBottom: ".75rem" }}>
        <select
          className="fg"
          value={activeSelCollege}
          onChange={(e) => setActiveSelCollege(e.target.value)}
        >
          <option value="">-- All Colleges --</option>
          {colleges.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      {filteredBranches.map((b) => (
        <div
          key={b.id}
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            background: "rgba(0,0,0,.3)",
            padding: ".4rem .8rem",
            borderRadius: ".5rem",
            marginBottom: ".4rem",
          }}
        >
          <span>{b.name}</span>
          <div style={{ display: "flex", gap: ".3rem" }}>
            <button
              type="button"
              className="btn btn-sm btn-outline-primary"
              onClick={() => edit(b.id, b.name)}
            >
              Edit
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline-danger"
              onClick={() => del(b.id)}
            >
              Del
            </button>
          </div>
        </div>
      ))}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: ".5rem",
          marginTop: ".5rem",
        }}
      >
        {!activeSelCollege && (
          <p style={{ color: "#f87171", fontSize: ".8rem" }}>
            ⚠ Select a college above to add a branch
          </p>
        )}
        <div style={{ display: "flex", gap: ".5rem" }}>
          <input
            className="fg"
            placeholder="Branch name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={!activeSelCollege}
          />
          <button
            type="button"
            className="btn-neon btn-sm"
            onClick={add}
            disabled={!activeSelCollege}
          >
            Add
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Semesters Tab ─────────────────────────────────────────────────────────────
function SemestersTab({
  actor,
  semesters,
  setLoading,
  onRefresh,
}: {
  actor: ReturnType<typeof useActor>["actor"];
  semesters: Semester[];
  setLoading: (v: boolean) => void;
  onRefresh: () => void;
}) {
  const [name, setName] = useState("");
  const add = async () => {
    if (!actor || !name.trim()) return;
    setLoading(true);
    await actor.addSemester(name.trim());
    setLoading(false);
    setName("");
    onRefresh();
  };
  const del = async (id: string) => {
    if (!actor) return;
    setLoading(true);
    await actor.deleteSemester(id);
    setLoading(false);
    onRefresh();
  };
  const edit = async (id: string, old: string) => {
    const n = window.prompt("New name", old);
    if (!n || !actor) return;
    setLoading(true);
    await actor.updateSemester(id, n);
    setLoading(false);
    onRefresh();
  };
  return (
    <div className="glass-card cp">
      <h5 style={{ marginBottom: ".75rem" }}>Semesters</h5>
      {semesters.map((s) => (
        <div
          key={s.id}
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            background: "rgba(0,0,0,.3)",
            padding: ".4rem .8rem",
            borderRadius: ".5rem",
            marginBottom: ".4rem",
          }}
        >
          <span>{s.name}</span>
          <div style={{ display: "flex", gap: ".3rem" }}>
            <button
              type="button"
              className="btn btn-sm btn-outline-primary"
              onClick={() => edit(s.id, s.name)}
            >
              Edit
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline-danger"
              onClick={() => del(s.id)}
            >
              Del
            </button>
          </div>
        </div>
      ))}
      <div style={{ display: "flex", gap: ".5rem", marginTop: ".5rem" }}>
        <input
          className="fg"
          placeholder="e.g. Semester 6"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button type="button" className="btn-neon btn-sm" onClick={add}>
          Add
        </button>
      </div>
    </div>
  );
}

// ── Subjects Tab ──────────────────────────────────────────────────────────────
function SubjectsTab({
  actor,
  branches,
  semesters,
  subjects,
  colleges,
  setLoading,
  onRefresh,
}: {
  actor: ReturnType<typeof useActor>["actor"];
  branches: Branch[];
  semesters: Semester[];
  subjects: Subject[];
  colleges: College[];
  setLoading: (v: boolean) => void;
  onRefresh: () => void;
}) {
  const [college, setCollege] = useState("");
  const [br, setBr] = useState("");
  const [sm, setSm] = useState("");
  const [name, setName] = useState("");
  const filteredBranches = college
    ? branches.filter((b) => b.collegeId === college)
    : [];
  const filtered = subjects.filter(
    (s) => s.branchId === br && s.semesterId === sm,
  );
  const add = async () => {
    if (!actor || !br || !sm || !name.trim()) return;
    setLoading(true);
    await actor.addSubject(name.trim(), br, sm);
    setLoading(false);
    setName("");
    onRefresh();
  };
  const del = async (id: string) => {
    if (!actor) return;
    setLoading(true);
    await actor.deleteSubject(id);
    setLoading(false);
    onRefresh();
  };
  return (
    <div className="glass-card cp">
      <h5 style={{ marginBottom: ".75rem" }}>Subjects</h5>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))",
          gap: ".5rem",
          marginBottom: ".75rem",
        }}
      >
        <select
          className="fg"
          value={college}
          onChange={(e) => {
            setCollege(e.target.value);
            setBr("");
            setSm("");
          }}
        >
          <option value="">-- College --</option>
          {colleges.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          className="fg"
          value={br}
          onChange={(e) => setBr(e.target.value)}
          disabled={!college}
        >
          <option value="">-- Branch --</option>
          {filteredBranches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <select
          className="fg"
          value={sm}
          onChange={(e) => setSm(e.target.value)}
          disabled={!br}
        >
          <option value="">-- Semester --</option>
          {semesters.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <input
          className="fg"
          placeholder="Subject name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={!br || !sm}
        />
        <button
          type="button"
          className="btn-neon btn-sm"
          onClick={add}
          disabled={!br || !sm}
        >
          Add
        </button>
      </div>
      {!college ? (
        <p style={{ color: "#94a3b8", fontSize: ".85rem" }}>
          Select college first
        </p>
      ) : !br || !sm ? (
        <p style={{ color: "#94a3b8", fontSize: ".85rem" }}>
          Select branch &amp; semester
        </p>
      ) : filtered.length === 0 ? (
        <p style={{ color: "#94a3b8", fontSize: ".85rem" }}>None</p>
      ) : (
        filtered.map((s) => (
          <div
            key={s.id}
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: ".4rem 0",
              borderBottom: "1px solid #334155",
            }}
          >
            <span style={{ fontSize: ".9rem" }}>{s.name}</span>
            <button
              type="button"
              className="btn btn-sm btn-danger"
              onClick={() => del(s.id)}
            >
              Del
            </button>
          </div>
        ))
      )}
    </div>
  );
}

// ── Syllabus Tab ──────────────────────────────────────────────────────────────
function SyllabusTab({
  actor,
  branches,
  semesters,
  subjects,
  colleges,
  setLoading,
}: {
  actor: ReturnType<typeof useActor>["actor"];
  branches: Branch[];
  semesters: Semester[];
  subjects: Subject[];
  colleges: College[];
  setLoading: (v: boolean) => void;
}) {
  const [college, setCollege] = useState("");
  const [br, setBr] = useState("");
  const [sm, setSm] = useState("");
  const [sub, setSub] = useState("");
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [_sylId, setSylId] = useState("");
  const [msg, setMsg] = useState("");
  const filteredBranches = college
    ? branches.filter((b) => b.collegeId === college)
    : [];
  const filteredSubs = subjects.filter(
    (s) => s.branchId === br && s.semesterId === sm,
  );

  const loadSyl = async (subId: string) => {
    if (!actor || !subId) return;
    setLoading(true);
    const s = await actor.getSyllabus(subId);
    setLoading(false);
    if (s) {
      setSylId(s.id);
      setChapters(JSON.parse(JSON.stringify(s.chapters)));
    } else {
      setSylId("");
      setChapters([]);
    }
  };

  const save = async () => {
    if (!actor || !sub) return;
    setLoading(true);
    await actor.saveSyllabus(sub, chapters);
    setLoading(false);
    setMsg("Saved!");
    setTimeout(() => setMsg(""), 2000);
  };

  const updCh = (ci: number, title: string) =>
    setChapters((chs) => chs.map((c, i) => (i === ci ? { ...c, title } : c)));
  const delCh = (ci: number) =>
    setChapters((chs) => chs.filter((_, i) => i !== ci));
  const addCh = () =>
    setChapters((chs) => [...chs, { title: "New Chapter", topics: [] }]);
  const addTp = (ci: number) =>
    setChapters((chs) =>
      chs.map((c, i) =>
        i === ci
          ? {
              ...c,
              topics: [...c.topics, { title: "New Topic", subtopics: [] }],
            }
          : c,
      ),
    );
  const delTp = (ci: number, ti: number) =>
    setChapters((chs) =>
      chs.map((c, i) =>
        i === ci ? { ...c, topics: c.topics.filter((_, j) => j !== ti) } : c,
      ),
    );
  const updTp = (ci: number, ti: number, title: string) =>
    setChapters((chs) =>
      chs.map((c, i) =>
        i === ci
          ? {
              ...c,
              topics: c.topics.map((t, j) => (j === ti ? { ...t, title } : t)),
            }
          : c,
      ),
    );
  const updSt = (ci: number, ti: number, val: string) =>
    setChapters((chs) =>
      chs.map((c, i) =>
        i === ci
          ? {
              ...c,
              topics: c.topics.map((t, j) =>
                j === ti
                  ? {
                      ...t,
                      subtopics: val
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean),
                    }
                  : t,
              ),
            }
          : c,
      ),
    );

  return (
    <div className="glass-card cp">
      <h5 style={{ marginBottom: ".75rem" }}>Syllabus Builder</h5>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))",
          gap: ".5rem",
          marginBottom: ".75rem",
        }}
      >
        <select
          className="fg"
          value={college}
          onChange={(e) => {
            setCollege(e.target.value);
            setBr("");
            setSm("");
            setSub("");
            setChapters([]);
          }}
        >
          <option value="">-- College --</option>
          {colleges.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          className="fg"
          value={br}
          onChange={(e) => {
            setBr(e.target.value);
            setSm("");
            setSub("");
            setChapters([]);
          }}
          disabled={!college}
        >
          {" "}
          <option value="">-- Branch --</option>
          {filteredBranches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <select
          className="fg"
          value={sm}
          onChange={(e) => {
            setSm(e.target.value);
            setSub("");
            setChapters([]);
          }}
          disabled={!br}
        >
          <option value="">-- Semester --</option>
          {semesters.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select
          className="fg"
          value={sub}
          onChange={(e) => {
            setSub(e.target.value);
            loadSyl(e.target.value);
          }}
          disabled={!sm}
        >
          <option value="">-- Subject --</option>
          {filteredSubs.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
      {sub && (
        <>
          {chapters.map((ch, ci) => (
            <div
              // biome-ignore lint/suspicious/noArrayIndexKey: no stable id available
              key={ci}
              className="glass"
              style={{ padding: ".75rem", marginBottom: ".75rem" }}
            >
              <div
                style={{ display: "flex", gap: ".5rem", marginBottom: ".5rem" }}
              >
                <input
                  className="fg"
                  style={{ flex: 1 }}
                  value={ch.title}
                  onChange={(e) => updCh(ci, e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={() => delCh(ci)}
                >
                  ✖
                </button>
              </div>
              {ch.topics.map((tp, ti) => (
                <div
                  // biome-ignore lint/suspicious/noArrayIndexKey: no stable id available
                  key={ti}
                  style={{
                    marginLeft: "1rem",
                    borderLeft: "3px solid #3b82f6",
                    paddingLeft: ".75rem",
                    marginBottom: ".5rem",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      gap: ".5rem",
                      marginBottom: ".25rem",
                    }}
                  >
                    <input
                      className="fg"
                      style={{ flex: 1 }}
                      value={tp.title}
                      onChange={(e) => updTp(ci, ti, e.target.value)}
                    />
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-danger"
                      onClick={() => delTp(ci, ti)}
                    >
                      ✖
                    </button>
                  </div>
                  <input
                    className="fg"
                    value={tp.subtopics.join(", ")}
                    onChange={(e) => updSt(ci, ti, e.target.value)}
                    placeholder="subtopics comma-separated"
                  />
                </div>
              ))}
              <button
                type="button"
                className="btn btn-sm btn-outline-light"
                onClick={() => addTp(ci)}
              >
                + Topic
              </button>
            </div>
          ))}
          <div
            style={{
              display: "flex",
              gap: ".5rem",
              marginTop: ".5rem",
              flexWrap: "wrap",
            }}
          >
            <button type="button" className="btn-neon btn-sm" onClick={addCh}>
              + Add Chapter
            </button>
            <button type="button" className="btn-neon btn-sm" onClick={save}>
              Save Syllabus
            </button>
          </div>
          {msg && (
            <div className="alert alert-success" style={{ marginTop: ".5rem" }}>
              {msg}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ── Upload Tab ────────────────────────────────────────────────────────────────
function UploadTab({
  actor,
  branches,
  semesters,
  subjects,
  colleges,
  setLoading: _setLoading2,
  storageClient,
}: {
  actor: ReturnType<typeof useActor>["actor"];
  branches: Branch[];
  semesters: Semester[];
  subjects: Subject[];
  colleges: College[];
  setLoading: (v: boolean) => void;
  storageClient: StorageClient | null;
}) {
  const [college, setCollege] = useState("");
  const [br, setBr] = useState("");
  const [sm, setSm] = useState("");
  const [sub, setSub] = useState("");
  const [cat, setCat] = useState("notes");
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [allowDl, setAllowDl] = useState(true);
  const [prog, setProg] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState("");
  const [msgT, setMsgT] = useState("success");
  const filteredBranches = college
    ? branches.filter((b) => b.collegeId === college)
    : [];
  const filteredSubs = subjects.filter(
    (s) => s.branchId === br && s.semesterId === sm,
  );

  const doUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !actor ||
      !storageClient ||
      !br ||
      !sm ||
      !sub ||
      !title.trim() ||
      !file
    ) {
      setMsg("Fill all fields");
      setMsgT("warning");
      return;
    }
    setUploading(true);
    setProg(0);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const { hash } = await storageClient.putFile(bytes, (p) => setProg(p));
      await actor.addMaterial(
        title.trim(),
        file.name,
        file.type || "application/octet-stream",
        cat,
        br,
        sm,
        sub,
        allowDl,
        hash,
      );
      setProg(100);
      setMsg("✓ Material uploaded successfully!");
      setMsgT("success");
      setTitle("");
      setFile(null);
    } catch (err) {
      setMsg(`Upload failed: ${String(err)}`);
      setMsgT("danger");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="glass-card cp">
      <h5 style={{ marginBottom: ".75rem" }}>Upload Material</h5>
      <form onSubmit={doUpload}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))",
            gap: ".5rem",
            marginBottom: ".75rem",
          }}
        >
          <select
            className="fg"
            value={college}
            onChange={(e) => {
              setCollege(e.target.value);
              setBr("");
              setSm("");
              setSub("");
            }}
            required
          >
            <option value="">-- College --</option>
            {colleges.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            className="fg"
            value={br}
            onChange={(e) => {
              setBr(e.target.value);
              setSm("");
              setSub("");
            }}
            disabled={!college}
            required
          >
            <option value="">-- Branch --</option>
            {filteredBranches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <select
            className="fg"
            value={sm}
            onChange={(e) => {
              setSm(e.target.value);
              setSub("");
            }}
            disabled={!br}
            required
          >
            <option value="">-- Semester --</option>
            {semesters.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            className="fg"
            value={sub}
            onChange={(e) => setSub(e.target.value)}
            disabled={!sm}
            required
          >
            <option value="">-- Subject --</option>
            {filteredSubs.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            className="fg"
            value={cat}
            onChange={(e) => setCat(e.target.value)}
            required
          >
            <option value="notes">Notes</option>
            <option value="pyq">PYQ</option>
            <option value="lab">Lab</option>
            <option value="video">Video</option>
          </select>
          <input
            className="fg"
            placeholder="Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
          <input
            type="file"
            className="fg"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            required
          />
        </div>
        <label
          style={{
            display: "flex",
            alignItems: "center",
            gap: ".5rem",
            fontSize: ".85rem",
            marginBottom: ".75rem",
          }}
        >
          <input
            type="checkbox"
            checked={allowDl}
            onChange={(e) => setAllowDl(e.target.checked)}
            style={{ accentColor: "#3b82f6" }}
          />{" "}
          Allow Download
        </label>
        {uploading && (
          <div style={{ marginBottom: ".75rem" }}>
            <div
              style={{
                background: "rgba(255,255,255,.1)",
                borderRadius: "1rem",
                height: 10,
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  height: "100%",
                  width: `${prog}%`,
                  background: "linear-gradient(90deg,#3b82f6,#a855f7)",
                  transition: "width .3s",
                  borderRadius: "1rem",
                }}
              />
            </div>
            <div
              style={{
                fontSize: ".8rem",
                color: "#60a5fa",
                textAlign: "center",
                marginTop: ".25rem",
              }}
            >
              {prog}%
            </div>
          </div>
        )}
        <button type="submit" className="btn-neon btn-sm" disabled={uploading}>
          {uploading ? "Uploading…" : "Upload"}
        </button>
        {msg && (
          <div className={`alert alert-${msgT}`} style={{ marginTop: ".5rem" }}>
            {msg}
          </div>
        )}
      </form>
    </div>
  );
}

// ── Manage Tab ────────────────────────────────────────────────────────────────
function ManageTab({
  actor,
  branches,
  semesters,
  subjects,
  colleges,
  setLoading,
}: {
  actor: ReturnType<typeof useActor>["actor"];
  branches: Branch[];
  semesters: Semester[];
  subjects: Subject[];
  colleges: College[];
  setLoading: (v: boolean) => void;
}) {
  const [college, setCollege] = useState("");
  const [br, setBr] = useState("");
  const [sm, setSm] = useState("");
  const [sub, setSub] = useState("");
  const [mats, setMats] = useState<Material[]>([]);
  const filteredBranches = college
    ? branches.filter((b) => b.collegeId === college)
    : [];
  const filteredSubs = subjects.filter(
    (s) => s.branchId === br && s.semesterId === sm,
  );

  const load = async () => {
    if (!actor || !br || !sm || !sub) return;
    setLoading(true);
    const ms = await actor.getMaterialsByFilter(br, sm, sub);
    setMats(ms);
    setLoading(false);
  };

  const toggle = async (id: string) => {
    if (!actor) return;
    setLoading(true);
    await actor.toggleMaterialDownload(id);
    setLoading(false);
    load();
  };
  const del = async (id: string) => {
    if (!actor) return;
    setLoading(true);
    await actor.deleteMaterial(id);
    setLoading(false);
    load();
  };

  return (
    <div className="glass-card cp">
      <h5 style={{ marginBottom: ".75rem" }}>Manage Materials</h5>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit,minmax(140px,1fr))",
          gap: ".5rem",
          marginBottom: ".75rem",
        }}
      >
        <select
          className="fg"
          value={college}
          onChange={(e) => {
            setCollege(e.target.value);
            setBr("");
            setSm("");
            setSub("");
            setMats([]);
          }}
        >
          <option value="">-- College --</option>
          {colleges.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          className="fg"
          value={br}
          onChange={(e) => {
            setBr(e.target.value);
            setSm("");
            setSub("");
            setMats([]);
          }}
          disabled={!college}
        >
          <option value="">-- Branch --</option>
          {filteredBranches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <select
          className="fg"
          value={sm}
          onChange={(e) => {
            setSm(e.target.value);
            setSub("");
            setMats([]);
          }}
          disabled={!br}
        >
          <option value="">-- Semester --</option>
          {semesters.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select
          className="fg"
          value={sub}
          onChange={(e) => setSub(e.target.value)}
          disabled={!sm}
        >
          <option value="">-- Subject --</option>
          {filteredSubs.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="btn-gl btn-sm"
          onClick={load}
          disabled={!sub}
        >
          Refresh
        </button>
      </div>
      {!mats.length ? (
        <p style={{ color: "#94a3b8", fontSize: ".85rem" }}>No materials</p>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table
            className="table tbl"
            style={{ width: "100%", borderCollapse: "collapse" }}
          >
            <thead>
              <tr>
                <th>Title</th>
                <th>Cat</th>
                <th>Download</th>
                <th>Toggle</th>
                <th>Del</th>
              </tr>
            </thead>
            <tbody>
              {mats.map((m) => (
                <tr key={m.id}>
                  <td>{m.title}</td>
                  <td>{m.category}</td>
                  <td>{m.allowDownload ? "✓" : "✗"}</td>
                  <td>
                    <div
                      className={`tog${m.allowDownload ? " on" : ""}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => toggle(m.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") toggle(m.id);
                      }}
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      onClick={() => del(m.id)}
                    >
                      ✖
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ── Tests Tab ─────────────────────────────────────────────────────────────────
function TestsTab({
  actor,
  branches,
  semesters,
  subjects,
  colleges,
  setLoading,
  storageClient,
}: {
  actor: ReturnType<typeof useActor>["actor"];
  branches: Branch[];
  semesters: Semester[];
  subjects: Subject[];
  colleges: College[];
  setLoading: (v: boolean) => void;
  storageClient: StorageClient | null;
}) {
  const [allTests, setAllTests] = useState<Test[]>([]);
  const [editId, setEditId] = useState("");
  const [title, setTitle] = useState("");
  const [college, setCollege] = useState("");
  const [br, setBr] = useState("");
  const [sm, setSm] = useState("");
  const [sub, setSub] = useState("");
  const [dur, setDur] = useState(0);
  const [neg, setNeg] = useState(0);
  const [mpq, setMpq] = useState(1);
  const [partial, setPartial] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [netMode, setNetMode] = useState("any");
  const [qFields, setQFields] = useState<QField[]>([emptyQ()]);
  const [fMsg, setFMsg] = useState("");
  const [fMsgT, setFMsgT] = useState("success");
  const filteredBranches = college
    ? branches.filter((b) => b.collegeId === college)
    : [];
  const filteredSubs = subjects.filter(
    (s) => s.branchId === br && s.semesterId === sm,
  );

  function emptyQ(): QField {
    return {
      text: "",
      imageData: "",
      options: [
        { text: "", imageData: "" },
        { text: "", imageData: "" },
        { text: "", imageData: "" },
        { text: "", imageData: "" },
      ],
      correct: 0,
      multiCorrect: false,
      solutionText: "",
      solutionImageData: "",
    };
  }

  const loadTests = async () => {
    if (!actor) return;
    setLoading(true);
    setAllTests(await actor.getTests());
    setLoading(false);
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: actor-only dep intentional
  useEffect(() => {
    loadTests();
  }, [actor]);

  const resetForm = () => {
    setEditId("");
    setTitle("");
    setCollege("");
    setBr("");
    setSm("");
    setSub("");
    setDur(0);
    setNeg(0);
    setMpq(1);
    setPartial(false);
    setShuffle(false);
    setNetMode("any");
    setQFields([emptyQ()]);
  };

  const loadEdit = async (id: string) => {
    if (!actor) return;
    setLoading(true);
    const tr = await actor.getTest(id);
    setLoading(false);
    if (!tr) return;
    const t = tr;
    setEditId(id);
    setTitle(t.title);
    // Find the college for this branch
    const foundBranch = branches.find((b) => b.id === t.branchId);
    if (foundBranch) setCollege(foundBranch.collegeId);
    setBr(t.branchId);
    setSm(t.semesterId);
    setSub(t.subjectId);
    setDur(Number(t.duration));
    setNeg(t.negMarks);
    setMpq(t.marksPerQ);
    setPartial(t.partialMarking);
    setShuffle(t.shuffle);
    setNetMode(t.networkMode);
    setQFields(
      t.questions.map((q) => ({
        text: q.text,
        imageData: q.imageData ?? "",
        options: q.options.map((o) => ({
          text: o.text,
          imageData: o.imageData ?? "",
        })),
        correct: parseCorrect(q.correct),
        multiCorrect: q.multiCorrect,
        solutionText: q.solutionText ?? "",
        solutionImageData: q.solutionImageData ?? "",
      })),
    );
  };

  const publish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor || !title.trim() || !br || !sm || !sub) {
      setFMsg("Fill all test details");
      setFMsgT("warning");
      return;
    }
    const questions: Question[] = qFields
      .filter((q) => q.text.trim())
      .map((q) => ({
        text: q.text,
        imageData: q.imageData || undefined,
        options: q.options.map((o) => ({
          text: o.text,
          imageData: o.imageData || undefined,
        })),
        correct: JSON.stringify(q.correct),
        multiCorrect: q.multiCorrect,
        solutionText: q.solutionText || undefined,
        solutionImageData: q.solutionImageData || undefined,
      }));
    if (!questions.length) {
      setFMsg("Add at least one question");
      setFMsgT("warning");
      return;
    }
    setLoading(true);
    try {
      if (editId) {
        await actor.updateTest(
          editId,
          title.trim(),
          br,
          sm,
          sub,
          BigInt(dur),
          neg,
          mpq,
          partial,
          shuffle,
          netMode,
          questions,
        );
        setFMsg("✓ Updated!");
        setFMsgT("success");
      } else {
        await actor.addTest(
          title.trim(),
          br,
          sm,
          sub,
          BigInt(dur),
          neg,
          mpq,
          partial,
          shuffle,
          netMode,
          questions,
        );
        setFMsg("✓ Published!");
        setFMsgT("success");
      }
      resetForm();
      loadTests();
    } catch (err) {
      setFMsg(`Failed: ${String(err)}`);
      setFMsgT("danger");
    } finally {
      setLoading(false);
    }
  };

  const delTest = async (id: string) => {
    if (!actor) return;
    setLoading(true);
    await actor.deleteTest(id);
    setLoading(false);
    loadTests();
  };

  const updQ = (qi: number, field: keyof QField, val: unknown) =>
    setQFields((qs) =>
      qs.map((q, i) => (i === qi ? { ...q, [field]: val } : q)),
    );
  const updOpt = (qi: number, oi: number, field: string, val: string) =>
    setQFields((qs) =>
      qs.map((q, i) =>
        i === qi
          ? {
              ...q,
              options: q.options.map((o, j) =>
                j === oi ? { ...o, [field]: val } : o,
              ),
            }
          : q,
      ),
    );

  const [qUploading, setQUploading] = useState<Record<string, boolean>>({});

  const uploadFileForQ = async (
    f: File,
    onDone: (result: string) => void,
    key: string,
  ) => {
    if (!f) return;
    if (f.type.startsWith("image/")) {
      // Keep images as base64 for inline preview
      const r = new FileReader();
      r.onload = (ev) => onDone(ev.target?.result as string);
      r.readAsDataURL(f);
    } else {
      // Upload non-image files via blob storage and store hash reference
      if (!storageClient) {
        alert("Storage not ready. Please wait and try again.");
        return;
      }
      setQUploading((prev) => ({ ...prev, [key]: true }));
      try {
        const bytes = new Uint8Array(await f.arrayBuffer());
        const { hash } = await storageClient.putFile(bytes);
        // Store as "blobhash:<filename>|<hash>" so we can display a download link
        onDone(`blobhash:${f.name}|${hash}`);
      } catch (err) {
        alert(`File upload failed: ${String(err)}`);
      } finally {
        setQUploading((prev) => ({ ...prev, [key]: false }));
      }
    }
  };

  const setOptImg = (qi: number, oi: number, f: File | null) => {
    if (!f) return;
    uploadFileForQ(
      f,
      (result) => updOpt(qi, oi, "imageData", result),
      `opt_${qi}_${oi}`,
    );
  };
  const setQImg = (qi: number, f: File | null) => {
    if (!f) return;
    uploadFileForQ(f, (result) => updQ(qi, "imageData", result), `q_${qi}`);
  };
  const setSolImg = (qi: number, f: File | null) => {
    if (!f) return;
    uploadFileForQ(
      f,
      (result) => updQ(qi, "solutionImageData", result),
      `sol_${qi}`,
    );
  };

  return (
    <div>
      <div className="glass-card cp" style={{ marginBottom: "1rem" }}>
        <h5 style={{ marginBottom: ".75rem" }}>
          {editId ? "Edit Test" : "Create MCQ Test"}
        </h5>
        <form onSubmit={publish}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))",
              gap: ".5rem",
              marginBottom: ".75rem",
            }}
          >
            <div>
              <label
                htmlFor="test-title-input"
                style={{ fontSize: ".8rem", color: "#94a3b8" }}
              >
                Test Title
              </label>
              <input
                id="test-title-input"
                className="fg"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Unit Test 1"
                required
              />
            </div>
            <div>
              <label
                htmlFor="test-college-select"
                style={{ fontSize: ".8rem", color: "#94a3b8" }}
              >
                College
              </label>
              <select
                id="test-college-select"
                className="fg"
                value={college}
                onChange={(e) => {
                  setCollege(e.target.value);
                  setBr("");
                  setSm("");
                  setSub("");
                }}
              >
                <option value="">-- College --</option>
                {colleges.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="test-branch-select"
                style={{ fontSize: ".8rem", color: "#94a3b8" }}
              >
                Branch
              </label>
              <select
                id="test-branch-select"
                className="fg"
                value={br}
                onChange={(e) => {
                  setBr(e.target.value);
                  setSm("");
                  setSub("");
                }}
                disabled={!college}
              >
                <option value="">-- Branch --</option>
                {filteredBranches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="test-sem-select"
                style={{ fontSize: ".8rem", color: "#94a3b8" }}
              >
                Semester
              </label>
              <select
                id="test-sem-select"
                className="fg"
                value={sm}
                onChange={(e) => {
                  setSm(e.target.value);
                  setSub("");
                }}
              >
                <option value="">-- Sem --</option>
                {semesters.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="test-sub-select"
                style={{ fontSize: ".8rem", color: "#94a3b8" }}
              >
                Subject
              </label>
              <select
                id="test-sub-select"
                className="fg"
                value={sub}
                onChange={(e) => setSub(e.target.value)}
              >
                <option value="">-- Subject --</option>
                {filteredSubs.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="test-dur-input"
                style={{ fontSize: ".8rem", color: "#94a3b8" }}
              >
                Duration (mins, 0=no limit)
              </label>
              <input
                id="test-dur-input"
                type="number"
                className="fg"
                value={dur}
                min={0}
                onChange={(e) => setDur(Number(e.target.value))}
              />
            </div>
            <div>
              <label
                htmlFor="test-neg-input"
                style={{ fontSize: ".8rem", color: "#94a3b8" }}
              >
                Neg marks/wrong
              </label>
              <input
                id="test-neg-input"
                type="number"
                className="fg"
                value={neg}
                step={0.25}
                min={0}
                onChange={(e) => setNeg(Number(e.target.value))}
              />
            </div>
            <div>
              <label
                htmlFor="test-mpq-input"
                style={{ fontSize: ".8rem", color: "#94a3b8" }}
              >
                Marks/correct
              </label>
              <input
                id="test-mpq-input"
                type="number"
                className="fg"
                value={mpq}
                step={0.5}
                min={0.5}
                onChange={(e) => setMpq(Number(e.target.value))}
              />
            </div>
            <div>
              <span
                style={{
                  fontSize: ".8rem",
                  color: "#94a3b8",
                  display: "block",
                  marginBottom: ".25rem",
                }}
              >
                Partial Marking
              </span>
              <div
                className={`tog${partial ? " on" : ""}`}
                role="button"
                tabIndex={0}
                onClick={() => setPartial((p) => !p)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") setPartial((p) => !p);
                }}
              />
            </div>
            <div>
              <span
                style={{
                  fontSize: ".8rem",
                  color: "#94a3b8",
                  display: "block",
                  marginBottom: ".25rem",
                }}
              >
                Shuffle Questions
              </span>
              <div
                className={`tog${shuffle ? " on" : ""}`}
                role="button"
                tabIndex={0}
                onClick={() => setShuffle((s) => !s)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") setShuffle((s) => !s);
                }}
              />
            </div>
            <div>
              <label
                htmlFor="test-netmode-select"
                style={{ fontSize: ".8rem", color: "#94a3b8" }}
              >
                Network Mode
              </label>
              <select
                id="test-netmode-select"
                className="fg"
                value={netMode}
                onChange={(e) => setNetMode(e.target.value)}
              >
                <option value="any">No restriction</option>
                <option value="offline">Offline only</option>
                <option value="online">Online only</option>
              </select>
            </div>
          </div>

          {/* Questions */}
          {qFields.map((q, qi) => (
            <div
              // biome-ignore lint/suspicious/noArrayIndexKey: no stable id available
              key={qi}
              className="glass"
              style={{ padding: ".75rem", marginBottom: ".75rem" }}
            >
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr auto",
                  gap: ".5rem",
                  marginBottom: ".5rem",
                }}
              >
                <div>
                  <label
                    htmlFor={`q-text-${qi}`}
                    style={{ fontSize: ".8rem", color: "#60a5fa" }}
                  >
                    Question Text
                  </label>
                  <input
                    id={`q-text-${qi}`}
                    className="fg"
                    value={q.text}
                    onChange={(e) => updQ(qi, "text", e.target.value)}
                    placeholder="Type question here..."
                  />
                </div>
                <div>
                  <label
                    htmlFor={`q-img-${qi}`}
                    style={{ fontSize: ".8rem", color: "#60a5fa" }}
                  >
                    Question Image
                  </label>
                  <input
                    id={`q-img-${qi}`}
                    type="file"
                    accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
                    className="fg"
                    onChange={(e) => setQImg(qi, e.target.files?.[0] ?? null)}
                    disabled={qUploading[`q_${qi}`]}
                  />
                  {qUploading[`q_${qi}`] && (
                    <small style={{ color: "#60a5fa" }}>Uploading…</small>
                  )}
                  {q.imageData?.startsWith("blobhash:") ? (
                    <small
                      style={{
                        color: "#86efac",
                        marginTop: ".25rem",
                        display: "block",
                      }}
                    >
                      📎 {q.imageData.split("|")[0].replace("blobhash:", "")}{" "}
                      (uploaded)
                    </small>
                  ) : q.imageData ? (
                    <img
                      src={q.imageData}
                      alt=""
                      style={{ maxHeight: 50, marginTop: ".25rem" }}
                    />
                  ) : null}
                </div>
              </div>
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: ".5rem",
                  fontSize: ".85rem",
                  marginBottom: ".5rem",
                }}
              >
                <input
                  type="checkbox"
                  checked={q.multiCorrect}
                  onChange={(e) => updQ(qi, "multiCorrect", e.target.checked)}
                  style={{ accentColor: "#3b82f6" }}
                />{" "}
                Multiple correct answers
              </label>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: ".5rem",
                }}
              >
                {q.options.map((opt, oi) => (
                  <div
                    // biome-ignore lint/suspicious/noArrayIndexKey: no stable id available
                    key={oi}
                    style={{
                      display: "flex",
                      gap: ".3rem",
                      alignItems: "center",
                    }}
                  >
                    <input
                      className="fg"
                      style={{ flex: 1 }}
                      placeholder={`Option ${oi + 1}`}
                      value={opt.text}
                      onChange={(e) => updOpt(qi, oi, "text", e.target.value)}
                    />
                    <input
                      type="file"
                      accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx"
                      style={{ width: 80, fontSize: ".7rem" }}
                      className="fg"
                      disabled={qUploading[`opt_${qi}_${oi}`]}
                      onChange={(e) =>
                        setOptImg(qi, oi, e.target.files?.[0] ?? null)
                      }
                    />
                    <label
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: ".2rem",
                        fontSize: ".8rem",
                        whiteSpace: "nowrap",
                      }}
                    >
                      <input
                        type={q.multiCorrect ? "checkbox" : "radio"}
                        name={`cor${qi}`}
                        checked={
                          q.multiCorrect
                            ? Array.isArray(q.correct)
                              ? (q.correct as number[]).includes(oi)
                              : false
                            : q.correct === oi
                        }
                        onChange={() => {
                          if (q.multiCorrect) {
                            const cs = Array.isArray(q.correct)
                              ? (q.correct as number[])
                              : [];
                            updQ(
                              qi,
                              "correct",
                              cs.includes(oi)
                                ? cs.filter((x) => x !== oi)
                                : [...cs, oi],
                            );
                          } else updQ(qi, "correct", oi);
                        }}
                        style={{ accentColor: "#3b82f6" }}
                      />{" "}
                      ✓
                    </label>
                  </div>
                ))}
              </div>
              <div
                style={{
                  marginTop: ".5rem",
                  border: "1px dashed rgba(59,130,246,.35)",
                  borderRadius: ".8rem",
                  padding: ".5rem",
                }}
              >
                <small style={{ color: "#60a5fa" }}>
                  <i className="bi bi-lightbulb" /> Solution (optional)
                </small>
                <textarea
                  className="fg"
                  rows={2}
                  value={q.solutionText}
                  onChange={(e) => updQ(qi, "solutionText", e.target.value)}
                  placeholder="Explanation..."
                  style={{ marginTop: ".3rem" }}
                />
                <input
                  type="file"
                  accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
                  className="fg"
                  style={{ marginTop: ".3rem" }}
                  disabled={qUploading[`sol_${qi}`]}
                  onChange={(e) => setSolImg(qi, e.target.files?.[0] ?? null)}
                />
                {qUploading[`sol_${qi}`] && (
                  <small style={{ color: "#60a5fa" }}>Uploading…</small>
                )}
                {q.solutionImageData?.startsWith("blobhash:") ? (
                  <small
                    style={{
                      color: "#86efac",
                      marginTop: ".25rem",
                      display: "block",
                    }}
                  >
                    📎{" "}
                    {q.solutionImageData.split("|")[0].replace("blobhash:", "")}{" "}
                    (uploaded)
                  </small>
                ) : q.solutionImageData ? (
                  <img
                    src={q.solutionImageData}
                    alt=""
                    style={{ maxHeight: 60, marginTop: ".25rem" }}
                  />
                ) : null}
              </div>
              <button
                type="button"
                className="btn btn-sm btn-outline-danger"
                style={{ marginTop: ".5rem" }}
                onClick={() =>
                  setQFields((qs) => qs.filter((_, i) => i !== qi))
                }
              >
                Remove Question
              </button>
            </div>
          ))}

          <div style={{ display: "flex", gap: ".5rem", flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn-gl btn-sm"
              onClick={() => setQFields((qs) => [...qs, emptyQ()])}
            >
              + Add Question
            </button>
            <button type="submit" className="btn-neon btn-sm">
              {editId ? "Save Changes" : "Publish Test"}
            </button>
            {editId && (
              <button
                type="button"
                className="btn-gl btn-sm"
                onClick={resetForm}
              >
                Cancel Edit
              </button>
            )}
          </div>
          {fMsg && (
            <div
              className={`alert alert-${fMsgT}`}
              style={{ marginTop: ".5rem" }}
            >
              {fMsg}
            </div>
          )}
        </form>
      </div>

      <div className="glass-card cp">
        <h5 style={{ marginBottom: ".75rem" }}>Published Tests</h5>
        {!allTests.length ? (
          <p style={{ color: "#94a3b8", fontSize: ".85rem" }}>No tests yet.</p>
        ) : (
          allTests.map((t) => {
            const bname =
              branches.find((b) => b.id === t.branchId)?.name ?? "-";
            const smname =
              semesters.find((s) => s.id === t.semesterId)?.name ?? "-";
            const subname =
              subjects.find((s) => s.id === t.subjectId)?.name ?? "-";
            return (
              <div
                key={t.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  background: "rgba(0,0,0,.2)",
                  padding: ".75rem",
                  borderRadius: "1rem",
                  marginBottom: ".5rem",
                  flexWrap: "wrap",
                  gap: ".5rem",
                }}
              >
                <div>
                  <strong>{t.title}</strong>
                  <div style={{ fontSize: ".8rem", color: "#94a3b8" }}>
                    {bname} | {smname} | {subname} | {t.questions.length}Q |{" "}
                    {t.marksPerQ} marks/Q
                    {t.negMarks > 0 ? ` | −${t.negMarks} neg` : ""}
                  </div>
                </div>
                <div style={{ display: "flex", gap: ".4rem" }}>
                  <button
                    type="button"
                    className="btn-neon btn-sm"
                    onClick={() => loadEdit(t.id)}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    onClick={() => delTest(t.id)}
                  >
                    Del
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

// ── Students Tab ──────────────────────────────────────────────────────────────
function StudentsTab({
  actor,
  setLoading,
}: {
  actor: ReturnType<typeof useActor>["actor"];
  setLoading: (v: boolean) => void;
}) {
  const [students, setStudents] = useState<User[]>([]);
  const [allRes, setAllRes] = useState<TestResult[]>([]);
  const [newPws, setNewPws] = useState<Record<string, string>>({});

  const load = async () => {
    if (!actor) return;
    setLoading(true);
    const [ss, rs] = await Promise.all([
      actor.getStudents(),
      actor.getAllResults(),
    ]);
    setStudents(ss);
    setAllRes(rs);
    setLoading(false);
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: actor-only dep intentional
  useEffect(() => {
    load();
  }, [actor]);

  const setFlag = async (
    u: User,
    field: "banned" | "blockedMaterials" | "blockedTests",
    val: boolean,
  ) => {
    if (!actor) return;
    setLoading(true);
    await actor.updateUserFlags(
      u.id,
      field === "banned" ? val : u.banned,
      field === "blockedMaterials" ? val : u.blockedMaterials,
      field === "blockedTests" ? val : u.blockedTests,
    );
    setLoading(false);
    load();
  };
  const setPw = async (uid: string, uname: string) => {
    const pw = newPws[uid]?.trim();
    if (!actor || !pw || pw.length < 4) {
      window.alert("Min 4 characters");
      return;
    }
    setLoading(true);
    await actor.adminSetPassword(uid, pw);
    setLoading(false);
    setNewPws((p) => ({ ...p, [uid]: "" }));
    window.alert(`Password for "${uname}" updated!`);
  };
  const del = async (uid: string, uname: string) => {
    if (!actor) return;
    if (!window.confirm(`Delete "${uname}" and ALL their test results?`))
      return;
    setLoading(true);
    await actor.deleteStudent(uid);
    setLoading(false);
    load();
  };

  if (!students.length)
    return (
      <div className="glass-card cp" style={{ padding: "1.25rem" }}>
        <p style={{ color: "#94a3b8" }}>No users yet.</p>
      </div>
    );

  return (
    <div className="glass-card cp" style={{ padding: "1.25rem" }}>
      <h5 style={{ marginBottom: ".75rem" }}>User Management</h5>
      <div style={{ overflowX: "auto" }}>
        <table
          className="table tbl"
          style={{
            width: "100%",
            borderCollapse: "collapse",
            fontSize: ".85rem",
          }}
        >
          <thead>
            <tr>
              <th>Username</th>
              <th>Phone</th>
              <th>Tests</th>
              <th>Avg%</th>
              <th>Status</th>
              <th>Set Password</th>
              <th>Controls</th>
              <th>Delete</th>
            </tr>
          </thead>
          <tbody>
            {students.map((u) => {
              const ur = allRes.filter((r) => r.userId === u.id);
              const avg = ur.length
                ? `${Math.round(
                    ur.reduce((a, r) => a + (r.score / r.total) * 100, 0) /
                      ur.length,
                  )}%`
                : "--";
              const st = u.banned ? (
                <span className="badge bg-danger">Banned</span>
              ) : u.blockedMaterials && u.blockedTests ? (
                <span className="badge bg-warning">Both Blocked</span>
              ) : u.blockedMaterials ? (
                <span className="badge bg-secondary">Mat Blocked</span>
              ) : u.blockedTests ? (
                <span className="badge bg-secondary">Tests Blocked</span>
              ) : (
                <span className="badge bg-success">Active</span>
              );
              return (
                <tr key={u.id}>
                  <td>
                    <strong>{u.username}</strong>
                  </td>
                  <td style={{ color: "#94a3b8" }}>{u.phone ?? "-"}</td>
                  <td>{ur.length}</td>
                  <td>{avg}</td>
                  <td>{st}</td>
                  <td>
                    <div
                      style={{
                        display: "flex",
                        gap: ".3rem",
                        alignItems: "center",
                      }}
                    >
                      <div className="pw-w" style={{ minWidth: 130 }}>
                        <input
                          type="password"
                          className="fg"
                          style={{
                            fontSize: ".8rem",
                            padding: ".3rem .8rem",
                            paddingRight: "2.2rem",
                          }}
                          placeholder="New password"
                          value={newPws[u.id] ?? ""}
                          onChange={(e) =>
                            setNewPws((p) => ({ ...p, [u.id]: e.target.value }))
                          }
                        />
                      </div>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary"
                        onClick={() => setPw(u.id, u.username)}
                      >
                        Set
                      </button>
                    </div>
                  </td>
                  <td>
                    <div
                      style={{
                        display: "flex",
                        gap: ".3rem",
                        flexWrap: "wrap",
                      }}
                    >
                      <button
                        type="button"
                        className={`btn btn-sm btn-outline-${u.blockedMaterials ? "success" : "warning"}`}
                        onClick={() =>
                          setFlag(u, "blockedMaterials", !u.blockedMaterials)
                        }
                      >
                        {u.blockedMaterials ? "Unblock Mat" : "Block Mat"}
                      </button>
                      <button
                        type="button"
                        className={`btn btn-sm btn-outline-${u.blockedTests ? "success" : "warning"}`}
                        onClick={() =>
                          setFlag(u, "blockedTests", !u.blockedTests)
                        }
                      >
                        {u.blockedTests ? "Unblock Tests" : "Block Tests"}
                      </button>
                      <button
                        type="button"
                        className={`btn btn-sm btn-${u.banned ? "success" : "danger"}`}
                        onClick={() => setFlag(u, "banned", !u.banned)}
                      >
                        {u.banned ? "Unban" : "Ban"}
                      </button>
                    </div>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      onClick={() => del(u.id, u.username)}
                    >
                      <i className="bi bi-trash3-fill" /> Delete
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Results Tab ───────────────────────────────────────────────────────────────
function ResultsTab({
  actor,
  branches,
  semesters,
  subjects,
  setLoading,
}: {
  actor: ReturnType<typeof useActor>["actor"];
  branches: Branch[];
  semesters: Semester[];
  subjects: Subject[];
  setLoading: (v: boolean) => void;
}) {
  const [br, setBr] = useState("");
  const [sm, setSm] = useState("");
  const [sub, setSub] = useState("");
  const [testId, setTestId] = useState("");
  const [testList, setTestList] = useState<Test[]>([]);
  const [results, setResults] = useState<TestResult[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const filteredSubs = subjects.filter(
    (s) => s.branchId === br && s.semesterId === sm,
  );

  const loadTests = async (subId: string) => {
    if (!actor || !subId) return;
    setLoading(true);
    setTestList(await actor.getTestsBySubject(subId));
    setLoading(false);
  };

  const loadResults = async () => {
    if (!actor || !testId) return;
    setLoading(true);
    const [rs, ss] = await Promise.all([
      actor.getResultsByTest(testId),
      actor.getStudents(),
    ]);
    setResults(rs);
    setUsers(ss);
    setLoading(false);
  };

  return (
    <div className="glass-card cp">
      <h5 style={{ marginBottom: ".75rem" }}>Test Results</h5>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit,minmax(140px,1fr))",
          gap: ".5rem",
          marginBottom: ".75rem",
        }}
      >
        <select
          className="fg"
          value={br}
          onChange={(e) => {
            setBr(e.target.value);
            setSm("");
            setSub("");
            setTestId("");
            setTestList([]);
            setResults([]);
          }}
        >
          <option value="">-- Branch --</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <select
          className="fg"
          value={sm}
          onChange={(e) => {
            setSm(e.target.value);
            setSub("");
            setTestId("");
            setTestList([]);
            setResults([]);
          }}
        >
          <option value="">-- Semester --</option>
          {semesters.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select
          className="fg"
          value={sub}
          onChange={(e) => {
            setSub(e.target.value);
            loadTests(e.target.value);
            setTestId("");
            setResults([]);
          }}
        >
          <option value="">-- Subject --</option>
          {filteredSubs.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select
          className="fg"
          value={testId}
          onChange={(e) => setTestId(e.target.value)}
        >
          <option value="">-- Test --</option>
          {testList.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </select>
      </div>
      <button
        type="button"
        className="btn-gl btn-sm"
        style={{ marginBottom: ".75rem" }}
        onClick={loadResults}
      >
        Load Results
      </button>
      {results.length === 0 ? (
        <p style={{ color: "#94a3b8", fontSize: ".85rem" }}>No results yet</p>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table
            className="table tbl"
            style={{ width: "100%", borderCollapse: "collapse" }}
          >
            <thead>
              <tr>
                <th>User</th>
                <th>Score</th>
                <th>%</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {results.map((r) => {
                const u = users.find((x) => x.id === r.userId);
                const pct = Math.round((r.score / r.total) * 100);
                return (
                  <tr key={r.id}>
                    <td>{u ? u.username : "?"}</td>
                    <td>
                      {r.score.toFixed(2)}/{r.total}
                    </td>
                    <td>{pct}%</td>
                    <td>{new Date(r.date).toLocaleString()}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
