const fs = require('fs');
const path = require('path');

const dbPath = path.resolve(__dirname, 'data.json');

const defaultData = {
  projects: [], // { projectId, closetId, jsonPayload, pdfPath, updatedAt }
  images: []    // { id, projectId, closetId, originalId, url, blobUrl, metadata, createdAt }
};

if (!fs.existsSync(dbPath)) {
  fs.writeFileSync(dbPath, JSON.stringify(defaultData, null, 2));
}

function readData() {
  const file = fs.readFileSync(dbPath, 'utf-8');
  let parsed = {};
  try {
     parsed = JSON.parse(file);
  } catch (e) {}
  if (!parsed.projects) parsed.projects = [];
  if (!parsed.images) parsed.images = [];
  return parsed;
}

function writeData(data) {
  fs.writeFileSync(dbPath, JSON.stringify(data, null, 2));
}

module.exports = {
  getProjects: () => readData().projects,
  getImages: () => readData().images,
  saveProject: (project) => {
    const data = readData();
    const index = data.projects.findIndex(p => p.projectId === project.projectId && p.closetId === project.closetId);
    project.updatedAt = new Date().toISOString();
    if (index >= 0) {
      data.projects[index] = { ...data.projects[index], ...project };
    } else {
      data.projects.push(project);
    }
    writeData(data);
  },
  saveImage: (image) => {
    const data = readData();
    image.id = Date.now() + Math.random().toString(36).substr(2, 5);
    image.createdAt = new Date().toISOString();
    data.images.push(image);
    writeData(data);
    return image.id;
  },
  saveSceneImages: (projectId, closetId, newImages) => {
    const data = readData();
    data.images = data.images.filter(i => !(i.projectId === projectId && i.closetId === closetId));
    newImages.forEach(img => {
      img.id = img.id || Date.now() + Math.random().toString(36).substr(2, 5);
      img.createdAt = new Date().toISOString();
      data.images.push(img);
    });
    writeData(data);
  }
};
