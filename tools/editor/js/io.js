function basenameFromPath(path) {
  const parts = String(path || '').split('/');
  return parts[parts.length - 1] || 'module.json';
}

export async function loadCourseFromRepo() {
  const manifestRes = await fetch('/public/courses/manifest.json', { cache: 'no-store' });
  if (!manifestRes.ok) {
    throw new Error(
      `No se pudo leer /public/courses/manifest.json (${manifestRes.status}). Asegúrate de iniciar el servidor estático desde la raíz del repositorio.`
    );
  }
  const manifest = await manifestRes.json();
  const modulesById = {};

  for (const modRef of manifest.modules || []) {
    const cleanPath = String(modRef.path || '').replace(/^\/+/, '');
    const modRes = await fetch(`/public/${cleanPath}`, { cache: 'no-store' });
    if (!modRes.ok) {
      throw new Error(`No se pudo leer /public/${cleanPath} (${modRes.status})`);
    }
    modulesById[modRef.id] = await modRes.json();
  }

  return { manifest, modulesById };
}

export async function importCourseFromFileList(fileList) {
  const files = Array.from(fileList || []);
  if (files.length === 0) return null;

  const parsedByName = new Map();
  for (const file of files) {
    const text = await file.text();
    parsedByName.set(file.name, JSON.parse(text));
  }

  const manifest = parsedByName.get('manifest.json');
  if (!manifest) {
    throw new Error('Debes incluir manifest.json entre los archivos seleccionados.');
  }

  const modulesById = {};
  for (const modRef of manifest.modules || []) {
    const fileName = basenameFromPath(modRef.path);
    if (parsedByName.has(fileName)) {
      modulesById[modRef.id] = parsedByName.get(fileName);
    }
  }

  return { manifest, modulesById };
}

function triggerDownload(filename, jsonObject) {
  const blob = new Blob([JSON.stringify(jsonObject, null, 2) + '\n'], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function exportCourseFiles(manifest, modulesById) {
  const entries = [{ filename: 'manifest.json', data: manifest }];
  for (const modRef of manifest.modules || []) {
    const mod = modulesById[modRef.id];
    if (mod) {
      entries.push({ filename: basenameFromPath(modRef.path), data: mod });
    }
  }

  if (typeof window.showDirectoryPicker === 'function') {
    try {
      const dirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
      for (const entry of entries) {
        const fileHandle = await dirHandle.getFileHandle(entry.filename, { create: true });
        const writable = await fileHandle.createWritable();
        await writable.write(JSON.stringify(entry.data, null, 2) + '\n');
        await writable.close();
      }
      return { method: 'fs-access', count: entries.length };
    } catch (err) {
      if (err && err.name === 'AbortError') {
        return { method: 'cancelled', count: 0 };
      }
    }
  }

  for (const entry of entries) {
    triggerDownload(entry.filename, entry.data);
  }
  return { method: 'download', count: entries.length };
}
