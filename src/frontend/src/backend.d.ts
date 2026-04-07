import type { Principal } from "@icp-sdk/core/principal";
export interface Some<T> {
    __kind__: "Some";
    value: T;
}
export interface None {
    __kind__: "None";
}
export type Option<T> = Some<T> | None;
export interface SimpleResult {
    ok: boolean;
    msg: string;
}
export interface User {
    id: string;
    username: string;
    blockedMaterials: boolean;
    password: string;
    role: string;
    banned: boolean;
    blockedTests: boolean;
    phone?: string;
}
export interface FileMeta {
    fileName: string;
    fileType: string;
    fileId: string;
    totalChunks: bigint;
    totalBytes: bigint;
}
export interface PendingTeacher {
    id: string;
    username: string;
    password: string;
    phone?: string;
    requestedAt: string;
}
export interface Test {
    id: string;
    title: string;
    duration: bigint;
    marksPerQ: number;
    semesterId: string;
    partialMarking: boolean;
    subjectId: string;
    questions: Array<Question>;
    negMarks: number;
    branchId: string;
    networkMode: string;
    shuffle: boolean;
}
export interface QuestionOption {
    imageData?: string;
    text: string;
}
export interface Chapter {
    title: string;
    topics: Array<Topic>;
}
export interface TestResult {
    id: string;
    total: number;
    userId: string;
    date: string;
    score: number;
    details: Array<ResultDetail>;
    testId: string;
}
export interface ResultDetail {
    sc: number;
    answeredLabel?: string;
    qText: string;
    correctIdxs: string;
    solutionText?: string;
    solutionImageData?: string;
    options: string;
    correctLabel?: string;
    answeredIdxs: string;
}
export interface Material {
    id: string;
    title: string;
    fileName: string;
    allowDownload: boolean;
    semesterId: string;
    fileType: string;
    subjectId: string;
    blobId: string;
    category: string;
    branchId: string;
}
export interface College {
    id: string;
    name: string;
}
export interface Topic {
    title: string;
    subtopics: Array<string>;
}
export interface Semester {
    id: string;
    name: string;
}
export interface Branch {
    id: string;
    name: string;
    collegeId: string;
}
export interface Question {
    imageData?: string;
    multiCorrect: boolean;
    text: string;
    correct: string;
    solutionText?: string;
    solutionImageData?: string;
    options: Array<QuestionOption>;
}
export interface AuthResult {
    ok: boolean;
    msg: string;
    user?: User;
}
export interface Subject {
    id: string;
    name: string;
    semesterId: string;
    branchId: string;
}
export interface Syllabus {
    id: string;
    chapters: Array<Chapter>;
    subjectId: string;
}
export interface backendInterface {
    addBranch(name: string, collegeId: string): Promise<Branch>;
    addCollege(name: string): Promise<College>;
    addMaterial(title: string, fileName: string, fileType: string, category: string, branchId: string, semesterId: string, subjectId: string, allowDownload: boolean, blobId: string): Promise<Material>;
    addResult(userId: string, testId: string, score: number, total: number, date: string, details: Array<ResultDetail>): Promise<TestResult>;
    addSemester(name: string): Promise<Semester>;
    addSubject(name: string, branchId: string, semesterId: string): Promise<Subject>;
    addTest(title: string, branchId: string, semesterId: string, subjectId: string, duration: bigint, negMarks: number, marksPerQ: number, partialMarking: boolean, shuffle: boolean, networkMode: string, questions: Array<Question>): Promise<Test>;
    adminSetPassword(userId: string, nw: string): Promise<SimpleResult>;
    approveTeacher(id: string): Promise<SimpleResult>;
    blockAdmin(id: string): Promise<boolean>;
    blockStudent(id: string): Promise<boolean>;
    blockTeacher(id: string): Promise<boolean>;
    changePassword(userId: string, cur: string, nw: string): Promise<SimpleResult>;
    deleteBranch(id: string): Promise<boolean>;
    deleteCollege(id: string): Promise<boolean>;
    deleteFile(fileId: string): Promise<boolean>;
    deleteMaterial(id: string): Promise<boolean>;
    deleteSemester(id: string): Promise<boolean>;
    deleteStudent(id: string): Promise<boolean>;
    deleteSubject(id: string): Promise<boolean>;
    deleteTeacher(id: string): Promise<boolean>;
    deleteTest(id: string): Promise<boolean>;
    finalizeFile(fileId: string, fileName: string, fileType: string, totalChunks: bigint, totalBytes: bigint): Promise<FileMeta>;
    getAllResults(): Promise<Array<TestResult>>;
    getBranches(): Promise<Array<Branch>>;
    getBranchesByCollege(collegeId: string): Promise<Array<Branch>>;
    getColleges(): Promise<Array<College>>;
    getFileChunk(fileId: string, chunkIndex: bigint): Promise<Uint8Array | null>;
    getFileMeta(fileId: string): Promise<FileMeta | null>;
    getFileMetadata(fileId: string): Promise<FileMeta | null>;
    getMaterialsByFilter(branchId: string, semesterId: string, subjectId: string): Promise<Array<Material>>;
    getMaterialsBySubjectAndCat(subjectId: string, category: string): Promise<Array<Material>>;
    getPendingTeachers(): Promise<Array<PendingTeacher>>;
    getResults(): Promise<Array<TestResult>>;
    getResultsByTest(testId: string): Promise<Array<TestResult>>;
    getResultsByUser(userId: string): Promise<Array<TestResult>>;
    getResultsByUserAndTest(userId: string, testId: string): Promise<Array<TestResult>>;
    getSemesters(): Promise<Array<Semester>>;
    getStudents(): Promise<Array<User>>;
    getSubjects(): Promise<Array<Subject>>;
    getSubjectsByFilter(branchId: string, semesterId: string): Promise<Array<Subject>>;
    getSyllabus(subjectId: string): Promise<Syllabus | null>;
    getTeachers(): Promise<Array<User>>;
    getTest(id: string): Promise<Test | null>;
    getTests(): Promise<Array<Test>>;
    getTestsBySubject(subjectId: string): Promise<Array<Test>>;
    getUser(id: string): Promise<User | null>;
    login(username: string, password: string): Promise<User | null>;
    register(username: string, password: string, phone: string | null): Promise<AuthResult>;
    registerTeacher(username: string, password: string, phone: string | null): Promise<AuthResult>;
    rejectTeacher(id: string): Promise<SimpleResult>;
    saveSyllabus(subjectId: string, chapters: Array<Chapter>): Promise<Syllabus>;
    saveTestResult(userId: string, testId: string, score: number, total: number, date: string, details: Array<ResultDetail>): Promise<TestResult>;
    setSyllabus(subjectId: string, chapters: Array<Chapter>): Promise<Syllabus>;
    superAdminSetPassword(userId: string, newPassword: string, role: string): Promise<SimpleResult>;
    toggleMaterialDownload(id: string): Promise<boolean>;
    unblockAdmin(id: string): Promise<boolean>;
    unblockStudent(id: string): Promise<boolean>;
    unblockTeacher(id: string): Promise<boolean>;
    updateBranch(id: string, name: string): Promise<boolean>;
    updateCollege(id: string, name: string): Promise<boolean>;
    updateSemester(id: string, name: string): Promise<boolean>;
    updateTest(id: string, title: string, branchId: string, semesterId: string, subjectId: string, duration: bigint, negMarks: number, marksPerQ: number, partialMarking: boolean, shuffle: boolean, networkMode: string, questions: Array<Question>): Promise<boolean>;
    updateUserFlags(id: string, banned: boolean, blockedMaterials: boolean, blockedTests: boolean): Promise<boolean>;
    uploadFileChunk(fileId: string, chunkIndex: bigint, data: Uint8Array): Promise<boolean>;
}
