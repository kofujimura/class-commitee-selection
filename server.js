const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const app = express();
const PORT = 3000;
const DATA_FILE = path.join(__dirname, 'data', 'candidates.json');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// CORS headers
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

// Helper: read data
function readData() {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      const initial = { candidates: [] };
      fs.writeFileSync(DATA_FILE, JSON.stringify(initial, null, 2), 'utf8');
      return initial;
    }
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    return JSON.parse(raw);
  } catch (e) {
    return { candidates: [] };
  }
}

// Helper: write data
function writeData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
}

// GET /api/candidates - returns all candidates
app.get('/api/candidates', (req, res) => {
  const data = readData();
  res.json(data.candidates);
});

// POST /api/candidates - add candidate
app.post('/api/candidates', (req, res) => {
  const { name, studentId, class: cls, committee } = req.body;

  if (!name || !studentId || !cls || !committee) {
    return res.status(400).json({ error: '全ての項目を入力してください。' });
  }

  const validClasses = ['A', 'B'];
  const validCommittees = ['総務委員', '文化祭委員', 'スポーツフェスティバル委員', '学会委員'];

  if (!validClasses.includes(cls)) {
    return res.status(400).json({ error: '無効なクラスです。' });
  }
  if (!validCommittees.includes(committee)) {
    return res.status(400).json({ error: '無効な委員の種類です。' });
  }

  const data = readData();
  const newCandidate = {
    id: crypto.randomUUID(),
    name: name.trim(),
    studentId: studentId.trim(),
    class: cls,
    committee,
    status: 'candidate',
    createdAt: new Date().toISOString()
  };

  data.candidates.push(newCandidate);
  writeData(data);

  res.status(201).json(newCandidate);
});

// DELETE /api/candidates/:id - delete a candidate
app.delete('/api/candidates/:id', (req, res) => {
  const { id } = req.params;
  const data = readData();
  const index = data.candidates.findIndex(c => c.id === id);

  if (index === -1) {
    return res.status(404).json({ error: '候補者が見つかりません。' });
  }

  data.candidates.splice(index, 1);
  writeData(data);

  res.json({ message: '削除しました。' });
});

// POST /api/lottery/:classId/:committee - run lottery
app.post('/api/lottery/:classId/:committee', (req, res) => {
  const { classId, committee } = req.params;
  const decodedCommittee = decodeURIComponent(committee);

  const data = readData();

  // Find all candidates with status "candidate" for this class+committee
  const eligibleCandidates = data.candidates.filter(
    c => c.class === classId && c.committee === decodedCommittee && c.status === 'candidate'
  );

  if (eligibleCandidates.length < 2) {
    return res.status(400).json({ error: '立候補者が2名未満のため抽選できません。' });
  }

  // Shuffle and pick 2
  const shuffled = [...eligibleCandidates].sort(() => Math.random() - 0.5);
  const selectedIds = new Set(shuffled.slice(0, 2).map(c => c.id));

  // Update statuses
  data.candidates = data.candidates.map(c => {
    if (c.class === classId && c.committee === decodedCommittee && c.status === 'candidate') {
      return { ...c, status: selectedIds.has(c.id) ? 'selected' : 'not_selected' };
    }
    return c;
  });

  writeData(data);

  const result = data.candidates.filter(
    c => c.class === classId && c.committee === decodedCommittee
  );

  res.json({ message: '抽選完了', candidates: result });
});

app.listen(PORT, () => {
  console.log(`サーバーが起動しました: http://localhost:${PORT}`);
});
