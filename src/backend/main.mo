import Map "mo:core/Map";
import Text "mo:core/Text";
import Nat "mo:core/Nat";



persistent actor StudyHubPro {

  public type User = {
    id: Text; username: Text; password: Text; role: Text;
    phone: ?Text; banned: Bool; blockedMaterials: Bool; blockedTests: Bool;
  };
  public type PendingTeacher = {
    id: Text; username: Text; password: Text; phone: ?Text; requestedAt: Text;
  };
  public type College = { id: Text; name: Text };
  public type Branch = { id: Text; name: Text; collegeId: Text };
  public type Semester = { id: Text; name: Text };
  public type Subject = { id: Text; name: Text; branchId: Text; semesterId: Text };
  public type Topic = { title: Text; subtopics: [Text] };
  public type Chapter = { title: Text; topics: [Topic] };
  public type Syllabus = { id: Text; subjectId: Text; chapters: [Chapter] };
  public type Material = {
    id: Text; title: Text; fileName: Text; fileType: Text;
    category: Text; branchId: Text; semesterId: Text; subjectId: Text;
    allowDownload: Bool; blobId: Text;
  };
  public type QuestionOption = { text: Text; imageData: ?Text };
  public type Question = {
    text: Text; imageData: ?Text; options: [QuestionOption];
    correct: Text; multiCorrect: Bool;
    solutionText: ?Text; solutionImageData: ?Text;
  };
  public type Test = {
    id: Text; title: Text; branchId: Text; semesterId: Text; subjectId: Text;
    duration: Nat; negMarks: Float; marksPerQ: Float;
    partialMarking: Bool; shuffle: Bool; networkMode: Text;
    questions: [Question];
  };
  public type ResultDetail = {
    qText: Text; sc: Float;
    answeredIdxs: Text; correctIdxs: Text;
    answeredLabel: ?Text; correctLabel: ?Text;
    solutionText: ?Text; solutionImageData: ?Text;
    options: Text;
  };
  public type TestResult = {
    id: Text; userId: Text; testId: Text;
    score: Float; total: Float; date: Text;
    details: [ResultDetail];
  };
  public type AuthResult = { ok: Bool; msg: Text; user: ?User };
  public type SimpleResult = { ok: Bool; msg: Text };
  // File chunk storage types
  public type FileChunk = { fileId: Text; chunkIndex: Nat; data: Blob };
  public type FileMeta = { fileId: Text; fileName: Text; fileType: Text; totalChunks: Nat; totalBytes: Nat };

  // Persistent state — no stable/preupgrade/postupgrade needed (EOP)
  var users      = Map.empty<Text, User>();
  var pending    = Map.empty<Text, PendingTeacher>();
  var colleges   = Map.empty<Text, College>();
  var branches   = Map.empty<Text, Branch>();
  var sems       = Map.empty<Text, Semester>();
  var subjs      = Map.empty<Text, Subject>();
  var sylls      = Map.empty<Text, Syllabus>();
  var mats       = Map.empty<Text, Material>();
  var tests      = Map.empty<Text, Test>();
  var res        = Map.empty<Text, TestResult>();
  var fileMeta   = Map.empty<Text, FileMeta>();
  var fileChunks = Map.empty<Text, FileChunk>();
  var nid : Nat  = 1;

  func gid() : Text { let i = nid; nid += 1; i.toText() };

  func seed() {
    // Seed owner
    var hasOwner = false;
    for ((_,u) in users.entries()) { if (u.role == "owner") hasOwner := true };
    if (not hasOwner) {
      let id = gid();
      users.add(id, { id; username="owner"; password="owner123"; role="owner";
                      phone=null; banned=false; blockedMaterials=false; blockedTests=false });
    };
    // Seed default teacher (approved)
    var hasTeacher = false;
    for ((_,u) in users.entries()) { if (u.username == "teacher" or u.username == "admin") hasTeacher := true };
    if (not hasTeacher) {
      let id = gid();
      users.add(id, { id; username="teacher"; password="teacher123"; role="teacher";
                      phone=null; banned=false; blockedMaterials=false; blockedTests=false });
    };
    // Seed default college if none exist
    if (colleges.size() == 0) {
      let c1 = gid(); colleges.add(c1, { id=c1; name="Default College" });
    };
    if (branches.size() == 0) {
      // Use first college id for seeded branches
      var defaultCollegeId = "";
      for ((cid, _) in colleges.entries()) { if (defaultCollegeId == "") defaultCollegeId := cid };
      let b1 = gid(); branches.add(b1, { id=b1; name="Computer Science"; collegeId=defaultCollegeId });
      let b2 = gid(); branches.add(b2, { id=b2; name="Civil Engineering"; collegeId=defaultCollegeId });
    };
    if (sems.size() == 0) {
      let s1 = gid(); sems.add(s1, { id=s1; name="Semester 3" });
      let s2 = gid(); sems.add(s2, { id=s2; name="Semester 4" });
      let s3 = gid(); sems.add(s3, { id=s3; name="Semester 5" });
    };
  };

  do { seed() };

  // ── Auth ───────────────────────────────────────────────────────────────────
  // Returns null if credentials don't match OR account is banned/blocked
  public query func login(username: Text, password: Text) : async ?User {
    for ((_,u) in users.entries()) {
      if (u.username == username and u.password == password) {
        if (u.banned) return null;
        return ?u;
      }
    };
    null;
  };

  public func register(username: Text, password: Text, phone: ?Text) : async AuthResult {
    for ((_,u) in users.entries()) {
      if (u.username == username) return { ok=false; msg="Username taken"; user=null }
    };
    let id = gid();
    let u : User = { id; username; password; role="student"; phone;
                     banned=false; blockedMaterials=false; blockedTests=false };
    users.add(id, u);
    { ok=true; msg="Registered!"; user=?u };
  };

  // Teacher registers -> goes to pending, needs owner approval
  public func registerTeacher(username: Text, password: Text, phone: ?Text) : async AuthResult {
    for ((_,u) in users.entries()) {
      if (u.username == username) return { ok=false; msg="Username already taken"; user=null }
    };
    for ((_,p) in pending.entries()) {
      if (p.username == username) return { ok=false; msg="Registration already pending"; user=null }
    };
    let id = gid();
    let pt : PendingTeacher = { id; username; password; phone; requestedAt="" };
    pending.add(id, pt);
    { ok=true; msg="Registration submitted. Awaiting owner approval."; user=null };
  };

  // Owner approves a pending teacher
  public func approveTeacher(id: Text) : async SimpleResult {
    switch (pending.get(id)) {
      case null { { ok=false; msg="Pending teacher not found" } };
      case (?pt) {
        let uid = gid();
        let u : User = { id=uid; username=pt.username; password=pt.password; role="teacher";
                         phone=pt.phone; banned=false; blockedMaterials=false; blockedTests=false };
        users.add(uid, u);
        pending.remove(id);
        { ok=true; msg="Teacher approved" };
      };
    };
  };

  // Owner rejects a pending teacher
  public func rejectTeacher(id: Text) : async SimpleResult {
    switch (pending.get(id)) {
      case null { { ok=false; msg="Pending teacher not found" } };
      case (_) { pending.remove(id); { ok=true; msg="Teacher rejected" } };
    };
  };

  public query func getPendingTeachers() : async [PendingTeacher] {
    pending.values().toArray();
  };

  public query func getTeachers() : async [User] {
    users.values().filter(func(u) { u.role == "teacher" }).toArray();
  };

  public func deleteTeacher(id: Text) : async Bool {
    switch (users.get(id)) {
      case null false;
      case (?u) {
        if (u.role != "teacher") return false;
        users.remove(id);
        true;
      };
    };
  };

  // Block a teacher/admin account — login will be denied (super admin only)
  public func blockTeacher(id: Text) : async Bool {
    switch (users.get(id)) {
      case null false;
      case (?u) {
        if (u.role != "teacher") return false;
        users.add(id, { u with banned=true });
        true;
      };
    };
  };

  // Unblock a teacher/admin account (super admin only)
  public func unblockTeacher(id: Text) : async Bool {
    switch (users.get(id)) {
      case null false;
      case (?u) {
        if (u.role != "teacher") return false;
        users.add(id, { u with banned=false });
        true;
      };
    };
  };

  // blockAdmin / unblockAdmin — aliases for the updated "admin" terminology
  // Blocks a teacher/admin account so they cannot log in (super admin only)
  public func blockAdmin(id: Text) : async Bool {
    switch (users.get(id)) {
      case null false;
      case (?u) {
        if (u.role != "teacher") return false;
        users.add(id, { u with banned=true });
        true;
      };
    };
  };

  // Unblocks a teacher/admin account (super admin only)
  public func unblockAdmin(id: Text) : async Bool {
    switch (users.get(id)) {
      case null false;
      case (?u) {
        if (u.role != "teacher") return false;
        users.add(id, { u with banned=false });
        true;
      };
    };
  };

  // blockStudent / unblockStudent — for User (formerly Student) accounts
  public func blockStudent(id: Text) : async Bool {
    switch (users.get(id)) {
      case null false;
      case (?u) {
        if (u.role != "student") return false;
        users.add(id, { u with banned=true });
        true;
      };
    };
  };

  public func unblockStudent(id: Text) : async Bool {
    switch (users.get(id)) {
      case null false;
      case (?u) {
        if (u.role != "student") return false;
        users.add(id, { u with banned=false });
        true;
      };
    };
  };

  public query func getUser(id: Text) : async ?User { users.get(id) };

  public func changePassword(userId: Text, cur: Text, nw: Text) : async SimpleResult {
    switch (users.get(userId)) {
      case null { { ok=false; msg="User not found" } };
      case (?u) {
        if (u.password != cur) return { ok=false; msg="Current password incorrect" };
        users.add(userId, { u with password=nw });
        { ok=true; msg="Password updated!" };
      };
    };
  };

  // Admin sets password for a student/user (no OTP required)
  public func adminSetPassword(userId: Text, nw: Text) : async SimpleResult {
    switch (users.get(userId)) {
      case null { { ok=false; msg="Not found" } };
      case (?u) { users.add(userId, { u with password=nw }); { ok=true; msg="Updated" } };
    };
  };

  // Super admin sets password for any account (teacher or student) — no OTP/email/SMS
  // role parameter: "teacher" or "student"
  public func superAdminSetPassword(userId: Text, newPassword: Text, role: Text) : async SimpleResult {
    switch (users.get(userId)) {
      case null { { ok=false; msg="User not found" } };
      case (?u) {
        if (u.role != role) return { ok=false; msg="Role mismatch" };
        users.add(userId, { u with password=newPassword });
        { ok=true; msg="Password updated" };
      };
    };
  };

  public query func getStudents() : async [User] {
    users.values().filter(func(u) { u.role == "student" }).toArray();
  };

  public func updateUserFlags(id: Text, banned: Bool, blockedMaterials: Bool, blockedTests: Bool) : async Bool {
    switch (users.get(id)) {
      case null false;
      case (?u) { users.add(id, { u with banned; blockedMaterials; blockedTests }); true };
    };
  };

  public func deleteStudent(id: Text) : async Bool {
    switch (users.get(id)) {
      case null false;
      case (?u) {
        if (u.role != "student") return false;
        users.remove(id);
        // Remove associated results
        let toDelete = res.entries().filter(func((_, r)) { r.userId == id }).map(func((rid, _)) { rid }).toArray();
        for (rid in toDelete.values()) { res.remove(rid) };
        true;
      };
    };
  };

  // ── Colleges ───────────────────────────────────────────────────────────────
  public query func getColleges() : async [College] { colleges.values().toArray() };

  public func addCollege(name: Text) : async College {
    let id = gid(); let c = { id; name }; colleges.add(id, c); c;
  };

  public func updateCollege(id: Text, name: Text) : async Bool {
    switch (colleges.get(id)) {
      case null false;
      case (?c) { colleges.add(id, { c with name }); true };
    };
  };

  public func deleteCollege(id: Text) : async Bool {
    switch (colleges.get(id)) { case null false; case (_) { colleges.remove(id); true } };
  };

  // ── Branches ───────────────────────────────────────────────────────────────
  public query func getBranches() : async [Branch] { branches.values().toArray() };

  public query func getBranchesByCollege(collegeId: Text) : async [Branch] {
    branches.values().filter(func(b) { b.collegeId == collegeId }).toArray();
  };

  public func addBranch(name: Text, collegeId: Text) : async Branch {
    let id = gid(); let b = { id; name; collegeId }; branches.add(id, b); b;
  };

  public func updateBranch(id: Text, name: Text) : async Bool {
    switch (branches.get(id)) { case null false; case (?b) { branches.add(id, { b with name }); true } };
  };

  public func deleteBranch(id: Text) : async Bool {
    switch (branches.get(id)) { case null false; case (_) { branches.remove(id); true } };
  };

  // ── Semesters ──────────────────────────────────────────────────────────────
  public query func getSemesters() : async [Semester] { sems.values().toArray() };
  public func addSemester(name: Text) : async Semester {
    let id = gid(); let s = { id; name }; sems.add(id, s); s;
  };
  public func updateSemester(id: Text, name: Text) : async Bool {
    switch (sems.get(id)) { case null false; case (?s) { sems.add(id, { s with name }); true } };
  };
  public func deleteSemester(id: Text) : async Bool {
    switch (sems.get(id)) { case null false; case (_) { sems.remove(id); true } };
  };

  // ── Subjects ───────────────────────────────────────────────────────────────
  public query func getSubjects() : async [Subject] { subjs.values().toArray() };
  public query func getSubjectsByFilter(branchId: Text, semesterId: Text) : async [Subject] {
    subjs.values().filter(func(s) { s.branchId == branchId and s.semesterId == semesterId }).toArray();
  };
  public func addSubject(name: Text, branchId: Text, semesterId: Text) : async Subject {
    let id = gid(); let s = { id; name; branchId; semesterId }; subjs.add(id, s); s;
  };
  public func deleteSubject(id: Text) : async Bool {
    switch (subjs.get(id)) { case null false; case (_) { subjs.remove(id); true } };
  };

  // ── Syllabus ───────────────────────────────────────────────────────────────
  public query func getSyllabus(subjectId: Text) : async ?Syllabus {
    for ((_,s) in sylls.entries()) { if (s.subjectId == subjectId) return ?s };
    null;
  };
  public func saveSyllabus(subjectId: Text, chapters: [Chapter]) : async Syllabus {
    var eid : ?Text = null;
    for ((k,s) in sylls.entries()) { if (s.subjectId == subjectId) eid := ?k };
    let id = switch (eid) { case (?e) e; case null gid() };
    let s : Syllabus = { id; subjectId; chapters };
    sylls.add(id, s); s;
  };

  // setSyllabus — alias for saveSyllabus
  public func setSyllabus(subjectId: Text, chapters: [Chapter]) : async Syllabus {
    await saveSyllabus(subjectId, chapters);
  };

  // ── Materials ──────────────────────────────────────────────────────────────
  public query func getMaterialsBySubjectAndCat(subjectId: Text, category: Text) : async [Material] {
    mats.values().filter(func(m) { m.subjectId == subjectId and m.category == category }).toArray();
  };
  public query func getMaterialsByFilter(branchId: Text, semesterId: Text, subjectId: Text) : async [Material] {
    mats.values().filter(func(m) { m.branchId == branchId and m.semesterId == semesterId and m.subjectId == subjectId }).toArray();
  };
  public func addMaterial(title:Text, fileName:Text, fileType:Text, category:Text,
      branchId:Text, semesterId:Text, subjectId:Text, allowDownload:Bool, blobId:Text) : async Material {
    let id = gid();
    let m : Material = { id; title; fileName; fileType; category; branchId; semesterId; subjectId; allowDownload; blobId };
    mats.add(id, m); m;
  };
  public func toggleMaterialDownload(id: Text) : async Bool {
    switch (mats.get(id)) {
      case null false;
      case (?m) { mats.add(id, { m with allowDownload = not m.allowDownload }); true };
    };
  };
  public func deleteMaterial(id: Text) : async Bool {
    switch (mats.get(id)) { case null false; case (_) { mats.remove(id); true } };
  };

  // ── File Storage (Direct Canister Storage) ─────────────────────────────────
  // Upload a file chunk. Call repeatedly for each chunk, then call finalizeFile.
  public func uploadFileChunk(fileId: Text, chunkIndex: Nat, data: Blob) : async Bool {
    let chunkKey = fileId # "-" # chunkIndex.toText();
    fileChunks.add(chunkKey, { fileId; chunkIndex; data });
    true;
  };

  // Finalize a file upload by storing metadata
  public func finalizeFile(fileId: Text, fileName: Text, fileType: Text, totalChunks: Nat, totalBytes: Nat) : async FileMeta {
    let meta : FileMeta = { fileId; fileName; fileType; totalChunks; totalBytes };
    fileMeta.add(fileId, meta);
    meta;
  };

  // Get file metadata
  public query func getFileMeta(fileId: Text) : async ?FileMeta {
    fileMeta.get(fileId);
  };

  // getFileMetadata — alias for getFileMeta (matches discovery contract name)
  public query func getFileMetadata(fileId: Text) : async ?FileMeta {
    fileMeta.get(fileId);
  };

  // Get a specific chunk of a file
  public query func getFileChunk(fileId: Text, chunkIndex: Nat) : async ?Blob {
    let chunkKey = fileId # "-" # chunkIndex.toText();
    switch (fileChunks.get(chunkKey)) {
      case null null;
      case (?chunk) ?chunk.data;
    };
  };

  // Delete a file and all its chunks
  public func deleteFile(fileId: Text) : async Bool {
    switch (fileMeta.get(fileId)) {
      case null false;
      case (?meta) {
        fileMeta.remove(fileId);
        var i = 0;
        while (i < meta.totalChunks) {
          let chunkKey = fileId # "-" # i.toText();
          fileChunks.remove(chunkKey);
          i += 1;
        };
        true;
      };
    };
  };

  // ── Tests ──────────────────────────────────────────────────────────────────
  public query func getTests() : async [Test] { tests.values().toArray() };
  public query func getTestsBySubject(subjectId: Text) : async [Test] {
    tests.values().filter(func(t) { t.subjectId == subjectId }).toArray();
  };
  public query func getTest(id: Text) : async ?Test { tests.get(id) };
  public func addTest(title:Text, branchId:Text, semesterId:Text, subjectId:Text,
      duration:Nat, negMarks:Float, marksPerQ:Float,
      partialMarking:Bool, shuffle:Bool, networkMode:Text, questions:[Question]) : async Test {
    let id = gid();
    let t : Test = { id; title; branchId; semesterId; subjectId; duration; negMarks; marksPerQ;
                     partialMarking; shuffle; networkMode; questions };
    tests.add(id, t); t;
  };
  public func updateTest(id:Text, title:Text, branchId:Text, semesterId:Text, subjectId:Text,
      duration:Nat, negMarks:Float, marksPerQ:Float,
      partialMarking:Bool, shuffle:Bool, networkMode:Text, questions:[Question]) : async Bool {
    switch (tests.get(id)) {
      case null false;
      case (?t) {
        tests.add(id, { t with title; branchId; semesterId; subjectId; duration;
                               negMarks; marksPerQ; partialMarking; shuffle; networkMode; questions });
        true;
      };
    };
  };
  public func deleteTest(id: Text) : async Bool {
    switch (tests.get(id)) { case null false; case (_) { tests.remove(id); true } };
  };

  // ── Results ────────────────────────────────────────────────────────────────
  public func addResult(userId:Text, testId:Text, score:Float, total:Float,
      date:Text, details:[ResultDetail]) : async TestResult {
    let id = gid();
    let r : TestResult = { id; userId; testId; score; total; date; details };
    res.add(id, r); r;
  };
  // saveTestResult — alias for addResult (matches discovery contract name)
  public func saveTestResult(userId:Text, testId:Text, score:Float, total:Float,
      date:Text, details:[ResultDetail]) : async TestResult {
    await addResult(userId, testId, score, total, date, details);
  };
  public query func getResultsByUser(userId: Text) : async [TestResult] {
    res.values().filter(func(r) { r.userId == userId }).toArray();
  };
  public query func getResultsByUserAndTest(userId: Text, testId: Text) : async [TestResult] {
    res.values().filter(func(r) { r.userId == userId and r.testId == testId }).toArray();
  };
  public query func getResultsByTest(testId: Text) : async [TestResult] {
    res.values().filter(func(r) { r.testId == testId }).toArray();
  };
  public query func getAllResults() : async [TestResult] { res.values().toArray() };
  // getResults — alias for getAllResults (matches discovery contract name)
  public query func getResults() : async [TestResult] { res.values().toArray() };
};
