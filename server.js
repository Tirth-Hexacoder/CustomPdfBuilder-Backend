const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const db = require('./database');

const app = express();
const port = process.env.PORT || 4000;

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

const publicDir = path.join(__dirname, 'public');
const uploadsDir = path.join(publicDir, 'uploads');
const pdfsDir = path.join(publicDir, 'pdfs');

[publicDir, uploadsDir, pdfsDir].forEach((dir) => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

app.use('/public', express.static(publicDir));

const saveBase64Image = (base64Data, filename) => {
  const base64Image = base64Data.split(';base64,').pop();
  const filePath = path.join(uploadsDir, filename);
  fs.writeFileSync(filePath, base64Image, { encoding: 'base64' });
  return `/public/uploads/${filename}`;
};

app.post('/api/save-scene', async (req, res) => {
  try {
    const { projectId, closetId, images } = req.body;
    
    if (!projectId || !closetId || !images) {
      return res.status(400).json({ error: 'Missing projectId, closetId or images' });
    }

    const savedImages = [];
    
    const compiledImages = [];

    for (const img of images) {
      let serverUrl = img.url || img.imageUrl || img.blobUrl || '';
      let relativeUrl = serverUrl;

      // Extract relative path if client sent full URL back
      if (serverUrl.startsWith(`http://localhost:${port}`)) {
        relativeUrl = serverUrl.replace(`http://localhost:${port}`, '');
      }

      if (serverUrl.startsWith('data:image')) {
        const extMatch = serverUrl.match(/data:image\/([a-zA-Z0-9]+);base64/);
        const ext = extMatch ? extMatch[1] : 'png';
        const filename = `${projectId}_${closetId}_${img.id || Date.now()}.${ext}`;
        relativeUrl = saveBase64Image(serverUrl, filename);
      }

      compiledImages.push({
        projectId,
        closetId,
        originalId: img.id || "manual",
        url: relativeUrl,
        blobUrl: img.blobUrl || img.url,
        metadata: JSON.stringify({ type: img.type, cameraInfo: img.cameraInfo, info: img.info })
      });

      savedImages.push({
        ...img,
        url: `http://localhost:${port}${relativeUrl}`,
      });
    }

    db.saveSceneImages(projectId, closetId, compiledImages);

    res.json({ success: true, savedImages });
  } catch (error) {
    console.error('Error saving scene images:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/project/:projectId/closet/:closetId', async (req, res) => {
  const { projectId, closetId } = req.params;
  
  try {
    const project = db.getProjects().find(p => p.projectId === projectId && p.closetId === closetId);
    const images = db.getImages().filter(img => img.projectId === projectId && img.closetId === closetId);

    const formattedImages = images.map(row => {
      const meta = row.metadata ? JSON.parse(row.metadata) : {};
      return {
        id: row.originalId,
        url: `http://localhost:${port}${row.url}`,
        type: meta.type || "3D",
        cameraInfo: meta.cameraInfo || null,
        info: meta.info || {
          openAllDoors: false,
          propsType: "female",
          showObjects: false,
          tempVisibleIndex: [true, true, true, true],
          wall: -1
        }
      };
    });

    res.json({
      success: true,
      hasSavedJson: !!(project && project.jsonPayload),
      jsonPayload: project ? JSON.parse(project.jsonPayload) : null,
      images: formattedImages
    });

  } catch (error) {
    console.error('Error fetching project:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/project/:projectId/closet/:closetId/save', async (req, res) => {
  const { projectId, closetId } = req.params;
  const { jsonPayload } = req.body;

  try {
    db.saveProject({
      projectId,
      closetId,
      jsonPayload: JSON.stringify(jsonPayload)
    });

    res.json({ success: true, message: 'Project snapshot saved successfully.' });
  } catch (error) {
    console.error('Error saving project:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

const uploadPdf = multer({ dest: pdfsDir });
app.post('/api/project/:projectId/closet/:closetId/export', uploadPdf.single('pdf'), async (req, res) => {
  const { projectId, closetId } = req.params;
  const { jsonPayload } = req.body;
  const pdfFile = req.file;

  try {
    let payloadStr = jsonPayload;
    if (typeof jsonPayload !== 'string') payloadStr = JSON.stringify(jsonPayload);

    const pdfPath = pdfFile ? `/public/pdfs/${pdfFile.filename}` : null;

    db.saveProject({
      projectId,
      closetId,
      jsonPayload: payloadStr,
      pdfPath
    });

    res.json({ success: true, message: 'Export saved successfully.', pdfUrl: pdfPath ? `http://localhost:${port}${pdfPath}` : null });
  } catch (error) {
    console.error('Error saving export:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.listen(port, () => {
  console.log(`Backend API server running on http://localhost:${port}`);
});
