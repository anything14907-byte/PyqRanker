import { SubjectMeta, SubjectFile, FileCategory, SubjectNote, VideoResource, HubBackupData, UnitImageResource, DiagramOcclusionMask, PdfResource, ExamSession } from '../types';
import { storageService, DEFAULT_SUBJECTS } from './storageService';

const DB_NAME = 'PyqRankerHubDB';
const DB_VERSION = 4;

let dbInstance: IDBDatabase | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbInstance) {
    return Promise.resolve(dbInstance);
  }

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;

      // 1. Subjects store
      if (!db.objectStoreNames.contains('subjects')) {
        db.createObjectStore('subjects', { keyPath: 'id' });
      }

      // 2. Files store (PDFs, images, notes)
      if (!db.objectStoreNames.contains('files')) {
        const fileStore = db.createObjectStore('files', { keyPath: 'id' });
        fileStore.createIndex('subjectId', 'subjectId', { unique: false });
        fileStore.createIndex('category', 'category', { unique: false });
        fileStore.createIndex('subject_category', ['subjectId', 'category'], { unique: false });
      }

      // 3. Subject Notes (freeform text area)
      if (!db.objectStoreNames.contains('notes')) {
        db.createObjectStore('notes', { keyPath: 'subjectId' });
      }

      // 4. Videos (YouTube lecture vault)
      if (!db.objectStoreNames.contains('videos')) {
        const videoStore = db.createObjectStore('videos', { keyPath: 'id' });
        videoStore.createIndex('subjectId', 'subjectId', { unique: false });
      }

      // 5. StudyOS Permanent PDF Binary Store (No more expired blob URLs)
      if (!db.objectStoreNames.contains('StudyOS_PDF_Blobs')) {
        db.createObjectStore('StudyOS_PDF_Blobs', { keyPath: 'id' });
      }

      // 6. StudyOS Unit Images, Diagrams & PYQ Snapshots Store
      if (!db.objectStoreNames.contains('StudyOS_Unit_Images')) {
        const imgStore = db.createObjectStore('StudyOS_Unit_Images', { keyPath: 'id' });
        imgStore.createIndex('subjectId', 'subjectId', { unique: false });
        imgStore.createIndex('unitId', 'unitId', { unique: false });
        imgStore.createIndex('pyqId', 'pyqId', { unique: false });
      }

      // 7. PyqRanker Dedicated PDF Files Store (preserves legacy StudyOS_PDF_Blobs alongside)
      if (!db.objectStoreNames.contains('PyqRanker_PDF_Files')) {
        db.createObjectStore('PyqRanker_PDF_Files', { keyPath: 'id' });
      }
    };

    request.onsuccess = (event) => {
      dbInstance = (event.target as IDBOpenDBRequest).result;
      resolve(dbInstance);
    };

    request.onerror = (event) => {
      reject((event.target as IDBOpenDBRequest).error);
    };
  });
}

// Generate demo files so the dashboard is immediately rich and useful
function createDemoSvgDataUrl(title: string, subtitle: string, color: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000" viewBox="0 0 800 1000">
    <rect width="800" height="1000" fill="#121212"/>
    <rect x="20" y="20" width="760" height="960" rx="16" fill="#1A1A1A" stroke="${color}" stroke-width="2"/>
    <circle cx="400" cy="200" r="80" fill="${color}" opacity="0.15"/>
    <text x="400" y="210" fill="${color}" font-family="system-ui, sans-serif" font-size="28" font-weight="bold" text-anchor="middle">PyqRanker Document</text>
    <line x1="80" y1="320" x2="720" y2="320" stroke="rgba(250,250,250,0.1)" stroke-width="2"/>
    <text x="400" y="380" fill="#FAFAFA" font-family="system-ui, sans-serif" font-size="32" font-weight="bold" text-anchor="middle">${title}</text>
    <text x="400" y="430" fill="#A6A29A" font-family="system-ui, sans-serif" font-size="20" text-anchor="middle">${subtitle}</text>
    
    <rect x="80" y="490" width="640" height="140" rx="12" fill="rgba(250,250,250,0.03)" stroke="rgba(250,250,250,0.08)"/>
    <text x="110" y="540" fill="${color}" font-family="system-ui, sans-serif" font-size="18" font-weight="bold">KEY REVISION TOPICS:</text>
    <text x="110" y="580" fill="#D6D3CB" font-family="monospace" font-size="16">• Core Concepts, Formulas & Exam Rubric</text>
    <text x="110" y="610" fill="#D6D3CB" font-family="monospace" font-size="16">• Past 5-Year High Frequency Questions</text>
    
    <rect x="80" y="660" width="640" height="240" rx="12" fill="rgba(250,250,250,0.02)"/>
    <text x="110" y="710" fill="#A6A29A" font-family="system-ui, sans-serif" font-size="15">Stored locally in your browser's IndexedDB.</text>
    <text x="110" y="740" fill="#A6A29A" font-family="system-ui, sans-serif" font-size="15">Full screen zoom, rename, tab moving and done-tracking enabled.</text>
    <circle cx="400" cy="830" r="30" fill="${color}" opacity="0.3"/>
    <text x="400" y="838" fill="#FAFAFA" font-family="system-ui, sans-serif" font-size="20" font-weight="bold" text-anchor="middle">✓</text>
  </svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function getInitialDemoFiles(): SubjectFile[] {
  const now = Date.now();
  return [
    // OS Files
    {
      id: 'demo-os-pyq-2024',
      subjectId: 'os',
      name: '2024 End-Semester University Exam Paper.pdf',
      category: 'pyq',
      fileType: 'pdf',
      dataUrl: createDemoSvgDataUrl('2024 End-Semester Examination', 'Operating Systems (CS401) • 100 Marks', '#00E599'),
      size: 420000,
      year: '2024',
      examType: 'End Sem',
      isImportant: true,
      isDone: false,
      createdAt: now - 86400000 * 3
    },
    {
      id: 'demo-os-pyq-2023',
      subjectId: 'os',
      name: '2023 Mid-Semester Exam Paper with Solutions.pdf',
      category: 'pyq',
      fileType: 'pdf',
      dataUrl: createDemoSvgDataUrl('2023 Mid-Semester Paper', 'Process Scheduling & Deadlocks • 50 Marks', '#00E599'),
      size: 380000,
      year: '2023',
      examType: 'Mid Sem',
      isImportant: false,
      isDone: true,
      createdAt: now - 86400000 * 5
    },
    {
      id: 'demo-os-notes-1',
      subjectId: 'os',
      name: 'Prof. Rao — CPU Scheduling Algorithms & Gantt Charts.pdf',
      category: 'notes',
      fileType: 'pdf',
      dataUrl: createDemoSvgDataUrl('Lecture 12 Notes — CPU Scheduling', 'FCFS, SJF, SRTF, Priority & Round Robin Formulas', '#38BDF8'),
      size: 512000,
      date: 'Oct 14, 2026',
      isImportant: true,
      isDone: false,
      createdAt: now - 86400000 * 2
    },
    {
      id: 'demo-os-img-1',
      subjectId: 'os',
      name: 'Process State Transition Diagram & PCB Memory Layout.png',
      category: 'images',
      fileType: 'image',
      dataUrl: createDemoSvgDataUrl('Process State Transitions', 'New → Ready → Running → Waiting → Terminated', '#FFB800'),
      size: 290000,
      isImportant: true,
      isDone: false,
      createdAt: now - 86400000 * 4
    },

    // DBMS Files
    {
      id: 'demo-dbms-pyq-2024',
      subjectId: 'dbms',
      name: '2024 End-Semester DBMS University Paper.pdf',
      category: 'pyq',
      fileType: 'pdf',
      dataUrl: createDemoSvgDataUrl('2024 End Sem DBMS Paper', 'Normalization, ACID & B+ Trees • 100 Marks', '#38BDF8'),
      size: 450000,
      year: '2024',
      examType: 'End Sem',
      isImportant: true,
      isDone: false,
      createdAt: now - 86400000 * 3
    },
    {
      id: 'demo-dbms-notes-1',
      subjectId: 'dbms',
      name: 'Teacher Notes — B+ Tree Insertion & Deletion Steps.pdf',
      category: 'notes',
      fileType: 'pdf',
      dataUrl: createDemoSvgDataUrl('B+ Tree Indexing Guide', 'Step-by-step leaf splitting and root updates', '#00E599'),
      size: 380000,
      date: 'Oct 18, 2026',
      isImportant: false,
      isDone: true,
      createdAt: now - 86400000 * 6
    },
    {
      id: 'demo-dbms-img-1',
      subjectId: 'dbms',
      name: 'Whiteboard Photo — ER Diagram to Relational Schema Rules.png',
      category: 'images',
      fileType: 'image',
      dataUrl: createDemoSvgDataUrl('ER to Table Mapping Rules', 'Cardinality Ratios 1:1, 1:N, M:N Primary Keys', '#FFB800'),
      size: 340000,
      isImportant: true,
      isDone: false,
      createdAt: now - 86400000 * 2
    },

    // CN Files
    {
      id: 'demo-cn-pyq-2023',
      subjectId: 'cn',
      name: '2023 End-Semester Computer Networks Paper.pdf',
      category: 'pyq',
      fileType: 'pdf',
      dataUrl: createDemoSvgDataUrl('2023 End Sem CN Paper', 'OSI vs TCP/IP, Subnetting & Routing Algorithms', '#FFB800'),
      size: 410000,
      year: '2023',
      examType: 'End Sem',
      isImportant: true,
      isDone: false,
      createdAt: now - 86400000 * 5
    },
    {
      id: 'demo-cn-notes-1',
      subjectId: 'cn',
      name: 'Teacher Handout — IPv4 Subnetting & CIDR Cheat Sheet.pdf',
      category: 'notes',
      fileType: 'pdf',
      dataUrl: createDemoSvgDataUrl('CIDR Subnetting Formulas', 'Subnet Mask, Host Bits, Broadcast Address Formulas', '#00E599'),
      size: 320000,
      date: 'Oct 20, 2026',
      isImportant: true,
      isDone: false,
      createdAt: now - 86400000 * 1
    },

    // DSA Files
    {
      id: 'demo-dsa-pyq-2024',
      subjectId: 'dsa',
      name: '2024 Mid-Sem DSA Trees and Graphs Paper.pdf',
      category: 'pyq',
      fileType: 'pdf',
      dataUrl: createDemoSvgDataUrl('2024 Mid Sem DSA Paper', 'AVL Tree Rotations, Dijkstra & Prim • 50 Marks', '#FF5757'),
      size: 360000,
      year: '2024',
      examType: 'Mid Sem',
      isImportant: true,
      isDone: true,
      createdAt: now - 86400000 * 4
    },
    {
      id: 'demo-dsa-img-1',
      subjectId: 'dsa',
      name: 'Handwritten Notes — AVL Tree LL, RR, LR, RL Rotations.png',
      category: 'images',
      fileType: 'image',
      dataUrl: createDemoSvgDataUrl('AVL Tree Balance Factors', 'LL, RR, LR, RL Rotation Diagrams & Pseudocode', '#38BDF8'),
      size: 310000,
      isImportant: true,
      isDone: false,
      createdAt: now - 86400000 * 2
    }
  ];
}

function getInitialDemoNotes(subjectId: string): string {
  switch (subjectId) {
    case 'os':
      return `# Operating Systems — My Exam Cheat Sheet & Formulas

## 1. CPU Scheduling Formulas
- Turnaround Time (TAT) = Completion Time - Arrival Time
- Waiting Time (WT) = TAT - Burst Time
- Response Time = First CPU Allocation Time - Arrival Time

## 2. Banker's Algorithm Safety Test
- Need Matrix = Max Matrix - Allocation Matrix
- If Need <= Work, then Work = Work + Allocation; mark process finished.

## 3. Page Replacement
- FIFO: First In First Out (suffers from Belady's Anomaly)
- LRU: Least Recently Used (stack-based, no Belady's Anomaly)
- Optimal: Replaces page that will not be used for longest time in future.
`;
    case 'dbms':
      return `# DBMS Quick Revision Notes

## 1. Normal Forms Summary
- 1NF: Atomic values only, no multi-valued attributes.
- 2NF: In 1NF and no partial dependencies (Non-prime attribute fully functionally dependent on Candidate Key).
- 3NF: In 2NF and no transitive dependencies (For X -> A, either X is Super Key or A is Prime Attribute).
- BCNF: For every FD X -> A, X must be a Super Key.

## 2. ACID Properties
- Atomicity (All or None - managed by Recovery Manager)
- Consistency (Database remains in valid state before & after transaction)
- Isolation (Transactions execute without interference - Concurrency Control)
- Durability (Committed changes survive system crashes - Log manager)
`;
    case 'cn':
      return `# Computer Networks Revision Notes

## 1. OSI 7-Layer Protocol Stack
- Physical (Bits, Cables, Hubs)
- Data Link (Frames, MAC, Switches, CRC)
- Network (Packets, IP, Routers, OSPF/BGP)
- Transport (Segments, TCP/UDP, Ports, Flow Control)
- Session (Dialog control, Token management)
- Presentation (Encoding, Encryption, Compression)
- Application (HTTP, DNS, SMTP, FTP)

## 2. Subnetting Formula
- Number of Subnets = 2^(subnet bits)
- Usable Hosts per Subnet = 2^(host bits) - 2
`;
    case 'dsa':
      return `# Data Structures & Algorithms Key Points

## 1. Time Complexities
- QuickSort: Best O(N log N), Worst O(N^2)
- MergeSort: Always O(N log N)
- HeapSort: Always O(N log N)
- Binary Search: O(log N)

## 2. Graph Algorithms
- BFS: Uses Queue, Shortest path in unweighted graph O(V + E)
- DFS: Uses Stack / Recursion, Topological Sort, Cycle detection
- Dijkstra: Greedy, Shortest path with non-negative edge weights O((V + E) log V)
`;
    default:
      return `# Personal Study Notes for this Subject\n\n- Write formulas, key definitions, and exam reminders here.\n- Auto-saved instantly to your browser's IndexedDB.`;
  }
}

export const indexedDbService = {
  // ==========================================
  // SUBJECTS CRUD
  // ==========================================
  async getSubjects(): Promise<SubjectMeta[]> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('subjects', 'readonly');
      const store = tx.objectStore('subjects');
      const req = store.getAll();

      req.onsuccess = async () => {
        let subjects: SubjectMeta[] = req.result || [];

        // If empty in IndexedDB, migrate from localStorage if present
        if (subjects.length === 0) {
          const localSaved = storageService.getSubjects();
          if (localSaved && localSaved.length > 0) {
            subjects = localSaved;
            await this.saveAllSubjects(subjects);
          }
        }

        resolve(subjects);
      };

      req.onerror = () => reject(req.error);
    });
  },

  async saveSubject(subject: SubjectMeta): Promise<void> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('subjects', 'readwrite');
      const store = tx.objectStore('subjects');
      const req = store.put(subject);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  },

  async saveAllSubjects(subjects: SubjectMeta[]): Promise<void> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('subjects', 'readwrite');
      const store = tx.objectStore('subjects');
      subjects.forEach(s => store.put(s));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },

  async deleteSubject(subjectId: string): Promise<void> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['subjects', 'files', 'notes', 'videos'], 'readwrite');

      // 1. Delete subject
      tx.objectStore('subjects').delete(subjectId);

      // 2. Cascade delete files
      const fileStore = tx.objectStore('files');
      const fileIndex = fileStore.index('subjectId');
      const fileReq = fileIndex.getAllKeys(subjectId);
      fileReq.onsuccess = () => {
        const fileKeys = fileReq.result || [];
        fileKeys.forEach(k => fileStore.delete(k));
      };

      // 3. Cascade delete notes
      tx.objectStore('notes').delete(subjectId);

      // 4. Cascade delete videos
      const videoStore = tx.objectStore('videos');
      const videoIndex = videoStore.index('subjectId');
      const videoReq = videoIndex.getAllKeys(subjectId);
      videoReq.onsuccess = () => {
        const videoKeys = videoReq.result || [];
        videoKeys.forEach(k => videoStore.delete(k));
      };

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },

  // ==========================================
  // FILES CRUD (PDFs, Images, Notes)
  // ==========================================
  async getFiles(subjectId?: string, examId?: string): Promise<SubjectFile[]> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('files', 'readonly');
      const store = tx.objectStore('files');

      let req: IDBRequest<SubjectFile[]>;
      if (subjectId) {
        const index = store.index('subjectId');
        req = index.getAll(subjectId);
      } else {
        req = store.getAll();
      }

      req.onsuccess = () => {
        let results = req.result || [];
        if (examId) {
          results = results.filter(f => (f.examId || 'mid-sem') === examId);
        }
        resolve(results);
      };
      req.onerror = () => reject(req.error);
    });
  },

  async getFileCount(subjectId?: string, examId?: string): Promise<number> {
    const files = await this.getFiles(subjectId, examId);
    return files.length;
  },

  async addFile(file: SubjectFile): Promise<void> {
    const activeExam = file.examId || storageService.getActiveExam() || 'mid-sem';
    const normalizedFile: SubjectFile = { ...file, examId: activeExam };
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('files', 'readwrite');
      const store = tx.objectStore('files');
      const req = store.put(normalizedFile);
      req.onsuccess = () => resolve();
      req.onerror = () => {
        const err = req.error;
        if (err && (err.name === 'QuotaExceededError' || err.message?.toLowerCase().includes('quota'))) {
          reject(new Error('Storage quota exceeded! Your device or browser storage is full. Please export a backup and delete some unused files to free up space. Existing data has not been lost.'));
        } else {
          reject(err);
        }
      };
    });
  },

  async addFiles(files: SubjectFile[]): Promise<void> {
    const activeExam = storageService.getActiveExam() || 'mid-sem';
    const normalizedFiles = files.map(f => ({ ...f, examId: f.examId || activeExam }));
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('files', 'readwrite');
      const store = tx.objectStore('files');
      normalizedFiles.forEach(f => store.put(f));
      tx.oncomplete = () => resolve();
      tx.onerror = () => {
        const err = tx.error;
        if (err && (err.name === 'QuotaExceededError' || err.message?.toLowerCase().includes('quota'))) {
          reject(new Error('Storage quota exceeded! Your device or browser storage is full. Please export a backup and delete some unused files to free up space. Existing data has not been lost.'));
        } else {
          reject(err);
        }
      };
    });
  },

  async updateFile(file: SubjectFile): Promise<void> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('files', 'readwrite');
      const store = tx.objectStore('files');
      const updated = { ...file, updatedAt: Date.now() };
      const req = store.put(updated);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  },

  async deleteFile(id: string): Promise<void> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('files', 'readwrite');
      const store = tx.objectStore('files');
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  },

  async renameFile(id: string, newName: string): Promise<void> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('files', 'readwrite');
      const store = tx.objectStore('files');
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const file: SubjectFile | undefined = getReq.result;
        if (file) {
          file.name = newName;
          file.updatedAt = Date.now();
          store.put(file);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },

  async moveFile(id: string, newCategory: FileCategory): Promise<void> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('files', 'readwrite');
      const store = tx.objectStore('files');
      const getReq = store.get(id);

      getReq.onsuccess = () => {
        const file: SubjectFile | undefined = getReq.result;
        if (file) {
          file.category = newCategory;
          file.updatedAt = Date.now();
          store.put(file);
        }
      };

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },

  async toggleFileImportant(id: string): Promise<boolean> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('files', 'readwrite');
      const store = tx.objectStore('files');
      const getReq = store.get(id);
      let newState = false;

      getReq.onsuccess = () => {
        const file: SubjectFile | undefined = getReq.result;
        if (file) {
          newState = !file.isImportant;
          file.isImportant = newState;
          file.updatedAt = Date.now();
          store.put(file);
        }
      };

      tx.oncomplete = () => resolve(newState);
      tx.onerror = () => reject(tx.error);
    });
  },

  async toggleFileDone(id: string): Promise<boolean> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('files', 'readwrite');
      const store = tx.objectStore('files');
      const getReq = store.get(id);
      let newState = false;

      getReq.onsuccess = () => {
        const file: SubjectFile | undefined = getReq.result;
        if (file) {
          newState = !file.isDone;
          file.isDone = newState;
          file.updatedAt = Date.now();
          store.put(file);
        }
      };

      tx.oncomplete = () => resolve(newState);
      tx.onerror = () => reject(tx.error);
    });
  },

  // ==========================================
  // SUBJECT NOTES CRUD
  // ==========================================
  async getNotes(subjectId: string): Promise<string> {
    const db = await openDB();
    return new Promise((resolve) => {
      const tx = db.transaction('notes', 'readonly');
      const store = tx.objectStore('notes');
      const req = store.get(subjectId);
      req.onsuccess = () => {
        const note: SubjectNote | undefined = req.result;
        resolve(note ? note.content : '');
      };
      req.onerror = () => resolve('');
    });
  },

  async saveNotes(subjectId: string, content: string): Promise<void> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('notes', 'readwrite');
      const store = tx.objectStore('notes');
      const note: SubjectNote = {
        subjectId,
        content,
        lastUpdated: Date.now()
      };
      const req = store.put(note);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  },

  // ==========================================
  // VIDEOS (YOUTUBE VAULT)
  // ==========================================
  async getVideos(subjectId?: string): Promise<VideoResource[]> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('videos', 'readonly');
      const store = tx.objectStore('videos');

      let req: IDBRequest<VideoResource[]>;
      if (subjectId) {
        const index = store.index('subjectId');
        req = index.getAll(subjectId);
      } else {
        req = store.getAll();
      }

      req.onsuccess = () => {
        const list: VideoResource[] = req.result || [];
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  },

  async saveVideo(video: VideoResource): Promise<void> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('videos', 'readwrite');
      const store = tx.objectStore('videos');
      const req = store.put(video);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  },

  async saveAllVideos(videos: VideoResource[]): Promise<void> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('videos', 'readwrite');
      const store = tx.objectStore('videos');
      videos.forEach(v => store.put(v));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },

  async deleteVideo(id: string): Promise<void> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('videos', 'readwrite');
      const store = tx.objectStore('videos');
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  },

  async toggleVideoWatched(id: string): Promise<boolean> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('videos', 'readwrite');
      const store = tx.objectStore('videos');
      const req = store.get(id);
      let nextState = false;

      req.onsuccess = () => {
        const video: VideoResource | undefined = req.result;
        if (video) {
          nextState = !video.isWatched;
          video.isWatched = nextState;
          store.put(video);
        }
      };

      tx.oncomplete = () => resolve(nextState);
      tx.onerror = () => reject(tx.error);
    });
  },

  async updateVideoNotes(id: string, notes: string): Promise<void> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('videos', 'readwrite');
      const store = tx.objectStore('videos');
      const req = store.get(id);

      req.onsuccess = () => {
        const video: VideoResource | undefined = req.result;
        if (video) {
          video.notes = notes;
          store.put(video);
        }
      };

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },

  // ==========================================
  // STORAGE USAGE ESTIMATOR
  // ==========================================
  async getStorageUsage(): Promise<{ totalBytes: number; formatted: string; fileCount: number }> {
    const [files, pdfBlobs, unitImages] = await Promise.all([
      this.getFiles(),
      this.getAllPdfBlobs(),
      this.getUnitImages()
    ]);
    let totalBytes = files.reduce((sum, f) => sum + (f.size || 0), 0);
    for (const b of pdfBlobs) {
      if (b?.arrayBuffer?.byteLength) totalBytes += b.arrayBuffer.byteLength;
      else if (b?.blob?.size) totalBytes += b.blob.size;
      else if (typeof b?.dataUrl === 'string') totalBytes += Math.floor((b.dataUrl.length * 3) / 4);
    }
    for (const img of unitImages) {
      if (typeof img?.dataUrl === 'string') totalBytes += Math.floor((img.dataUrl.length * 3) / 4);
    }

    // If browser navigator.storage.estimate is available, also compare
    if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.estimate) {
      try {
        const estimate = await navigator.storage.estimate();
        if (estimate.usage && estimate.usage > totalBytes) {
          totalBytes = estimate.usage;
        }
      } catch (e) {
        // Fallback to computed totalBytes
      }
    }

    let formatted = '0 KB';
    if (totalBytes > 1024 * 1024) {
      formatted = (totalBytes / (1024 * 1024)).toFixed(1) + ' MB';
    } else if (totalBytes > 1024) {
      formatted = (totalBytes / 1024).toFixed(0) + ' KB';
    } else {
      formatted = totalBytes + ' Bytes';
    }

    return {
      totalBytes,
      formatted,
      fileCount: files.length + pdfBlobs.length + unitImages.length
    };
  },

  // ==========================================
  // EXPORT / IMPORT BACKUP (JSON)
  // ==========================================
  async exportCompleteBackup(): Promise<string> {
    const activeExamId = storageService.getActiveExam();
    const examSessions = storageService.getExamSessions();
    const subjectSortMode = (localStorage.getItem('pyq_subject_sort_mode') as 'date' | 'custom') || 'date';

    // Collect IndexedDB stores first so PDF binary records can be deduplicated from localStorage metadata
    const db = await openDB();
    const readStoreAll = <T,>(storeName: string): Promise<T[]> =>
      new Promise((resolve) => {
        if (!db.objectStoreNames.contains(storeName)) return resolve([]);
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      });

    const [files, notes, rawPdfBlobs, unitImages] = await Promise.all([
      readStoreAll<SubjectFile>('files'),
      readStoreAll<SubjectNote>('notes'),
      this.getAllPdfBlobs(),
      readStoreAll<UnitImageResource>('StudyOS_Unit_Images')
    ]);

    const bufferToDataUrl = (buffer: ArrayBuffer): string => {
      const bytes = new Uint8Array(buffer);
      let binary = '';
      const chunkSize = 0x8000;
      for (let i = 0; i < bytes.length; i += chunkSize) {
        const sub = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
        binary += String.fromCharCode.apply(null, Array.from(sub));
      }
      return `data:application/pdf;base64,${btoa(binary)}`;
    };

    const serializablePdfBlobMap = new Map<string, { id: string; dataUrl?: string; fileName?: string; extractedText?: string; updatedAt?: number }>();
    for (const rec of rawPdfBlobs) {
      if (!rec?.id) continue;
      let resolvedDataUrl = typeof rec.dataUrl === 'string' && rec.dataUrl.startsWith('data:') ? rec.dataUrl : undefined;
      if (!resolvedDataUrl && rec.arrayBuffer instanceof ArrayBuffer) {
        resolvedDataUrl = bufferToDataUrl(rec.arrayBuffer);
      } else if (!resolvedDataUrl && rec.blob instanceof Blob) {
        try {
          const buf = await rec.blob.arrayBuffer();
          resolvedDataUrl = bufferToDataUrl(buf);
        } catch {}
      }
      serializablePdfBlobMap.set(rec.id, {
        id: rec.id,
        dataUrl: resolvedDataUrl,
        fileName: rec.fileName,
        extractedText: rec.extractedText,
        updatedAt: rec.updatedAt || Date.now()
      });
    }

    // Collect full study data for all exam sessions
    const examData: Record<string, any> = {};
    for (const session of examSessions) {
      const sessionPdfs = storageService.getPdfs(session.id).map((pdf) => {
        if (pdf.dataUrl && pdf.dataUrl.startsWith('data:') && !serializablePdfBlobMap.has(pdf.id)) {
          serializablePdfBlobMap.set(pdf.id, {
            id: pdf.id,
            dataUrl: pdf.dataUrl,
            fileName: pdf.fileName,
            extractedText: pdf.extractedText,
            updatedAt: Date.now()
          });
        }
        // Keep pdf metadata lightweight while preserving dataUrl when binary isn't in IndexedDB
        if (serializablePdfBlobMap.has(pdf.id) && serializablePdfBlobMap.get(pdf.id)?.dataUrl) {
          const { dataUrl: _omit, ...rest } = pdf;
          return { ...rest, hasBinary: true };
        }
        return pdf;
      });

      examData[session.id] = {
        subjects: storageService.getSubjects(session.id),
        topics: storageService.getTopics(undefined, session.id),
        questions: storageService.getQuestions(session.id),
        tasks: storageService.getTasks(session.id),
        videos: storageService.getVideos(session.id),
        pdfs: sessionPdfs,
        pomodoroLogs: storageService.getPomodoroLogs(session.id),
        flashcards: storageService.getFlashcards(undefined, session.id)
      };
    }

    const pdfBlobs = Array.from(serializablePdfBlobMap.values());
    const storageUsage = await this.getStorageUsage();

    const backupPayload = {
      version: '3.3.0-complete',
      exportedAt: new Date().toISOString(),
      activeExamId,
      examSessions,
      subjectSortMode,
      // Root fields for active exam for backwards compatibility
      subjects: examData[activeExamId]?.subjects || [],
      topics: examData[activeExamId]?.topics || [],
      questions: examData[activeExamId]?.questions || [],
      tasks: examData[activeExamId]?.tasks || [],
      videos: examData[activeExamId]?.videos || [],
      pdfs: examData[activeExamId]?.pdfs || [],
      pomodoroLogs: examData[activeExamId]?.pomodoroLogs || [],
      flashcards: examData[activeExamId]?.flashcards || [],
      videoPositions: storageService.getVideoPlaybackPositions(),
      vaultActiveVideoId: storageService.getVaultActiveVideoId(),
      // All exam data
      examData,
      // IndexedDB files, notes, PDF binaries, and chapter diagrams
      files,
      notes,
      pdfBlobs,
      unitImages,
      storageBytes: storageUsage.totalBytes
    };

    const jsonStr = JSON.stringify(backupPayload, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `StudyOS_Backup_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    return jsonStr;
  },

  async importCompleteBackup(jsonContent: string): Promise<{ success: boolean; message: string }> {
    try {
      const parsedRaw = typeof jsonContent === 'string' ? JSON.parse(jsonContent) : jsonContent;

      if (!parsedRaw || typeof parsedRaw !== 'object') {
        return {
          success: false,
          message: 'Invalid backup file format. Expected a valid JSON object.'
        };
      }

      // Support all export wrappers: 3.x-complete (examData), 4.0 (masterState), or direct exams map
      const parsed = parsedRaw.masterState && typeof parsedRaw.masterState === 'object'
        ? { ...parsedRaw, ...parsedRaw.masterState }
        : parsedRaw;

      const rawExamMap: Record<string, any> | null =
        (parsed.examData && typeof parsed.examData === 'object' && parsed.examData) ||
        (parsed.exams && typeof parsed.exams === 'object' && parsed.exams) ||
        null;

      // 1. Collect all PDF binaries before writing localStorage so large dataUrls stay in IndexedDB only
      const dataUrlToArrayBuffer = (dataUrl: string): ArrayBuffer | undefined => {
        try {
          const commaIdx = dataUrl.indexOf(',');
          if (commaIdx === -1) return undefined;
          const base64 = dataUrl.slice(commaIdx + 1);
          const binary = atob(base64);
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
          }
          return bytes.buffer;
        } catch {
          return undefined;
        }
      };

      const restoredBlobMap = new Map<string, { id: string; blob?: Blob; arrayBuffer?: ArrayBuffer; dataUrl?: string; fileName?: string; extractedText?: string; updatedAt: number }>();
      if (Array.isArray(parsedRaw.pdfBlobs)) {
        for (const rec of parsedRaw.pdfBlobs) {
          if (!rec?.id) continue;
          const arrayBuffer = typeof rec.dataUrl === 'string' ? dataUrlToArrayBuffer(rec.dataUrl) : undefined;
          const blob = arrayBuffer ? new Blob([arrayBuffer], { type: 'application/pdf' }) : undefined;
          restoredBlobMap.set(rec.id, {
            id: rec.id,
            blob,
            arrayBuffer,
            dataUrl: typeof rec.dataUrl === 'string' ? rec.dataUrl : undefined,
            fileName: rec.fileName,
            extractedText: rec.extractedText,
            updatedAt: rec.updatedAt || Date.now()
          });
        }
      }

      const sanitizePdfsForLocalStorage = (pdfList: any[]): PdfResource[] => {
        if (!Array.isArray(pdfList)) return [];
        return pdfList.map((pdf) => {
          if (!pdf || typeof pdf !== 'object') return pdf;
          if (typeof pdf.dataUrl === 'string' && pdf.dataUrl.startsWith('data:')) {
            if (!restoredBlobMap.has(pdf.id)) {
              const arrayBuffer = dataUrlToArrayBuffer(pdf.dataUrl);
              const blob = arrayBuffer ? new Blob([arrayBuffer], { type: 'application/pdf' }) : undefined;
              restoredBlobMap.set(pdf.id, {
                id: pdf.id,
                blob,
                arrayBuffer,
                dataUrl: pdf.dataUrl,
                fileName: pdf.fileName,
                extractedText: pdf.extractedText,
                updatedAt: Date.now()
              });
            }
            const { dataUrl: _omit, ...rest } = pdf;
            return { ...rest, hasBinary: true };
          }
          return pdf;
        });
      };

      // 2. Wipe stale localStorage exam keys & legacy fallback keys so older device data can NEVER override fresh data
      const legacyKeysToClear = new Set<string>([
        'pyq_hud_subjects_v2', 'pyq_subjects', 'exam_hub_subjects',
        'pyq_hud_questions_v2', 'pyq_questions',
        'pyq_hud_tasks_v2', 'pyq_tasks',
        'pyq_hud_videos_v2', 'pyq_hud_pdfs_v2',
        'pyq_topics', 'studyos_topics', 'pyq_hud_topics_v2', 'exam_hub_topics',
        'pyq_hud_topics', 'studyos_v1_topics', 'studyos_v2_topics', 'studyos_topics_v1',
        'pyq_flashcards', 'exam_hub_flashcards', 'studyos_flashcards',
        'pyq_pomodoro_logs', 'exam_hub_pomodoro_logs'
      ]);
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k) continue;
        if (
          k.startsWith('exam_hub_v3_') ||
          k.startsWith('pyq_unit_isolation_v3_') ||
          legacyKeysToClear.has(k)
        ) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => {
        try {
          localStorage.removeItem(k);
        } catch {}
      });

      // 3. Restore Exam Sessions & Active Exam
      let restoredSessions: ExamSession[] = [];
      if (Array.isArray(parsed.examSessions) && parsed.examSessions.length > 0) {
        restoredSessions = parsed.examSessions;
      } else if (rawExamMap && Object.keys(rawExamMap).length > 0) {
        restoredSessions = Object.keys(rawExamMap).map((id, idx) => ({
          id,
          name: id === 'mid-sem' ? 'Mid Sem' : id === 'end-sem' ? 'End Sem' : id,
          isDefault: idx === 0,
          createdAt: Date.now() + idx
        }));
      }
      if (restoredSessions.length > 0) {
        storageService.saveExamSessions(restoredSessions);
      }

      const candidateActiveExam = typeof parsed.activeExamId === 'string' && parsed.activeExamId.trim()
        ? parsed.activeExamId.trim()
        : (restoredSessions[0]?.id || 'mid-sem');
      const activeExam = restoredSessions.length > 0 && !restoredSessions.some(s => s.id === candidateActiveExam)
        ? restoredSessions[0].id
        : candidateActiveExam;
      storageService.setActiveExam(activeExam);

      if (parsed.subjectSortMode) {
        localStorage.setItem('pyq_subject_sort_mode', parsed.subjectSortMode);
      }
      if (parsed.videoPositions && typeof parsed.videoPositions === 'object') {
        storageService.saveVideoPlaybackPositions(parsed.videoPositions);
      }
      if (parsed.vaultActiveVideoId && typeof parsed.vaultActiveVideoId === 'string') {
        storageService.setVaultActiveVideoId(parsed.vaultActiveVideoId);
      }

      // 4. Restore full per-exam study data (passing allowEmpty=true so cleared/empty exams stay empty instead of reverting)
      if (rawExamMap) {
        for (const [examId, data] of Object.entries(rawExamMap)) {
          if (!data || typeof data !== 'object') continue;
          storageService.saveSubjects(Array.isArray(data.subjects) ? data.subjects : [], examId);
          storageService.saveTopics(Array.isArray(data.topics) ? data.topics : [], examId, true);
          storageService.saveQuestions(Array.isArray(data.questions) ? data.questions : [], examId);
          storageService.saveTasks(Array.isArray(data.tasks) ? data.tasks : [], examId);
          storageService.saveVideos(Array.isArray(data.videos) ? data.videos : [], examId);
          storageService.savePdfs(sanitizePdfsForLocalStorage(data.pdfs || []), examId);
          storageService.savePomodoroLogs(Array.isArray(data.pomodoroLogs) ? data.pomodoroLogs : [], examId);
          storageService.saveFlashcards(Array.isArray(data.flashcards) ? data.flashcards : [], examId);
          localStorage.setItem(`pyq_unit_isolation_v3_${examId}`, 'true');
        }
      } else {
        storageService.saveSubjects(Array.isArray(parsed.subjects) ? parsed.subjects : [], activeExam);
        storageService.saveTopics(Array.isArray(parsed.topics) ? parsed.topics : [], activeExam, true);
        storageService.saveQuestions(Array.isArray(parsed.questions) ? parsed.questions : [], activeExam);
        storageService.saveTasks(Array.isArray(parsed.tasks) ? parsed.tasks : [], activeExam);
        storageService.saveVideos(Array.isArray(parsed.videos) ? parsed.videos : [], activeExam);
        storageService.savePdfs(sanitizePdfsForLocalStorage(parsed.pdfs || []), activeExam);
        storageService.savePomodoroLogs(Array.isArray(parsed.pomodoroLogs) ? parsed.pomodoroLogs : [], activeExam);
        storageService.saveFlashcards(Array.isArray(parsed.flashcards) ? parsed.flashcards : [], activeExam);
        localStorage.setItem(`pyq_unit_isolation_v3_${activeExam}`, 'true');
      }

      // Reset navigation keys cleanly to match restored active exam
      const restoredActiveSubjects = storageService.getSubjects(activeExam);
      const preferredSubId = typeof parsed.activeSubjectId === 'string' && restoredActiveSubjects.some(s => s.id === parsed.activeSubjectId)
        ? parsed.activeSubjectId
        : (restoredActiveSubjects[0]?.id || '');
      if (preferredSubId) {
        localStorage.setItem('exam_hub_v3_active_subject', preferredSubId);
      } else {
        localStorage.removeItem('exam_hub_v3_active_subject');
      }
      localStorage.setItem('exam_hub_v3_active_unit', 'all');
      localStorage.setItem('exam_hub_v3_current_view', 'today');

      // 5. Restore ALL IndexedDB stores (subjects, files, notes, videos, PDF binaries, and Unit Images)
      const db = await openDB();
      const txStores = ['subjects', 'files', 'notes', 'videos', 'StudyOS_PDF_Blobs', 'StudyOS_Unit_Images'];
      if (db.objectStoreNames.contains('PyqRanker_PDF_Files')) {
        txStores.push('PyqRanker_PDF_Files');
      }

      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(txStores, 'readwrite');

        txStores.forEach((storeName) => tx.objectStore(storeName).clear());

        const subjectStore = tx.objectStore('subjects');
        restoredActiveSubjects.forEach((s) => subjectStore.put(s));

        if (Array.isArray(parsedRaw.files)) {
          const fileStore = tx.objectStore('files');
          parsedRaw.files.forEach((f: any) => f && fileStore.put(f));
        }

        if (Array.isArray(parsedRaw.notes)) {
          const notesStore = tx.objectStore('notes');
          parsedRaw.notes.forEach((n: any) => n && notesStore.put(n));
        }

        const rootVideos = rawExamMap?.[activeExam]?.videos || parsed.videos || [];
        if (Array.isArray(rootVideos)) {
          const videoStore = tx.objectStore('videos');
          rootVideos.forEach((v: any) => v && videoStore.put(v));
        }

        if (restoredBlobMap.size > 0) {
          const legacyBlobStore = tx.objectStore('StudyOS_PDF_Blobs');
          const primaryBlobStore = db.objectStoreNames.contains('PyqRanker_PDF_Files')
            ? tx.objectStore('PyqRanker_PDF_Files')
            : null;
          restoredBlobMap.forEach((rec) => {
            legacyBlobStore.put(rec);
            primaryBlobStore?.put(rec);
          });
        }

        if (Array.isArray(parsedRaw.unitImages)) {
          const imgStore = tx.objectStore('StudyOS_Unit_Images');
          parsedRaw.unitImages.forEach((img: any) => img && imgStore.put(img));
        }

        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });

      return {
        success: true,
        message: `Successfully restored fresh data! (${restoredActiveSubjects.length} subjects, ${restoredBlobMap.size} PDF(s), ${parsedRaw.unitImages?.length || 0} diagram(s))`
      };
    } catch (err: any) {
      return {
        success: false,
        message: `Error importing backup: ${err.message || 'Corrupted file'}`
      };
    }
  },

  // ==========================================
  // PDF BINARY BLOB CRUD (PyqRanker_PDF_Files + Legacy StudyOS_PDF_Blobs)
  // ==========================================
  async savePdfBlob(id: string, payload: { blob?: Blob; arrayBuffer?: ArrayBuffer; dataUrl?: string; fileName?: string; extractedText?: string }): Promise<void> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const storeNames: string[] = [];
      if (db.objectStoreNames.contains('PyqRanker_PDF_Files')) storeNames.push('PyqRanker_PDF_Files');
      if (db.objectStoreNames.contains('StudyOS_PDF_Blobs')) storeNames.push('StudyOS_PDF_Blobs');
      if (storeNames.length === 0) return resolve();

      const tx = db.transaction(storeNames, 'readwrite');
      const record = {
        id,
        ...payload,
        updatedAt: Date.now()
      };
      for (const name of storeNames) {
        tx.objectStore(name).put(record);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },

  async getPdfBlob(id: string): Promise<{ id: string; blob?: Blob; arrayBuffer?: ArrayBuffer; dataUrl?: string; fileName?: string; extractedText?: string } | null> {
    const db = await openDB();
    const readFromStore = (storeName: string) =>
      new Promise<any>((resolve) => {
        if (!db.objectStoreNames.contains(storeName)) return resolve(null);
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).get(id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });

    const primary = await readFromStore('PyqRanker_PDF_Files');
    if (primary) return primary;
    return await readFromStore('StudyOS_PDF_Blobs');
  },

  async deletePdfBlob(id: string): Promise<void> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const storeNames: string[] = [];
      if (db.objectStoreNames.contains('PyqRanker_PDF_Files')) storeNames.push('PyqRanker_PDF_Files');
      if (db.objectStoreNames.contains('StudyOS_PDF_Blobs')) storeNames.push('StudyOS_PDF_Blobs');
      if (storeNames.length === 0) return resolve();

      const tx = db.transaction(storeNames, 'readwrite');
      for (const name of storeNames) {
        tx.objectStore(name).delete(id);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },

  async getAllPdfBlobs(): Promise<any[]> {
    const db = await openDB();
    const readAllFromStore = (storeName: string) =>
      new Promise<any[]>((resolve) => {
        if (!db.objectStoreNames.contains(storeName)) return resolve([]);
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      });

    const [primary, legacy] = await Promise.all([
      readAllFromStore('PyqRanker_PDF_Files'),
      readAllFromStore('StudyOS_PDF_Blobs')
    ]);
    const byId = new Map<string, any>();
    for (const r of legacy) {
      if (r?.id) byId.set(r.id, r);
    }
    for (const r of primary) {
      if (r?.id) byId.set(r.id, r);
    }
    return Array.from(byId.values());
  },

  // -------------------------------------------------------------
  // StudyOS Unit Images, Diagrams & PYQ Snapshots (Permanent Store)
  // -------------------------------------------------------------
  async saveUnitImage(image: UnitImageResource): Promise<UnitImageResource> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('StudyOS_Unit_Images', 'readwrite');
      const store = tx.objectStore('StudyOS_Unit_Images');
      const req = store.put(image);
      req.onsuccess = () => resolve(image);
      req.onerror = () => reject(req.error);
    });
  },

  async getUnitImages(subjectId?: string, unitId?: string): Promise<UnitImageResource[]> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('StudyOS_Unit_Images', 'readonly');
      const store = tx.objectStore('StudyOS_Unit_Images');
      const req = store.getAll();
      req.onsuccess = () => {
        let results: UnitImageResource[] = req.result || [];
        if (subjectId) {
          results = results.filter(img => img.subjectId === subjectId);
        }
        if (unitId && unitId !== 'all') {
          results = results.filter(img => img.unitId === unitId);
        }
        // Sort newest first
        results.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        resolve(results);
      };
      req.onerror = () => reject(req.error);
    });
  },

  async deleteUnitImage(id: string): Promise<void> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('StudyOS_Unit_Images', 'readwrite');
      const store = tx.objectStore('StudyOS_Unit_Images');
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  },

  async updateUnitImageMasks(id: string, masks: DiagramOcclusionMask[]): Promise<void> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('StudyOS_Unit_Images', 'readwrite');
      const store = tx.objectStore('StudyOS_Unit_Images');
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const item: UnitImageResource | undefined = getReq.result;
        if (!item) {
          resolve();
          return;
        }
        item.masks = masks;
        const putReq = store.put(item);
        putReq.onsuccess = () => resolve();
        putReq.onerror = () => reject(putReq.error);
      };
      getReq.onerror = () => reject(getReq.error);
    });
  },

  async updateUnitImageNotes(id: string, examNotes: string): Promise<void> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('StudyOS_Unit_Images', 'readwrite');
      const store = tx.objectStore('StudyOS_Unit_Images');
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const item: UnitImageResource | undefined = getReq.result;
        if (!item) {
          resolve();
          return;
        }
        item.examNotes = examNotes;
        const putReq = store.put(item);
        putReq.onsuccess = () => resolve();
        putReq.onerror = () => reject(putReq.error);
      };
      getReq.onerror = () => reject(getReq.error);
    });
  }
};
