import { CourseValidationError, ParsedCourse, ParsedCourseModule } from '../types/course';
import { buildParsedCourse, validateManifest, validateModule } from './validator';
import { resolveAppUrl } from '../utils/paths';

export type CourseLoadResult =
  | { ok: true; course: ParsedCourse }
  | { ok: false; errors: CourseValidationError[] };

export async function loadCourseFromManifest(
  manifestUrl = 'courses/manifest.json'
): Promise<CourseLoadResult> {
  const resolvedManifestUrl = resolveAppUrl(manifestUrl);
  let manifestRaw: unknown;

  try {
    const res = await fetch(resolvedManifestUrl, { cache: 'no-store' });
    if (!res.ok) {
      return {
        ok: false,
        errors: [
          {
            path: manifestUrl,
            message: `No se pudo cargar el manifiesto (${res.status} ${res.statusText}).`,
          },
        ],
      };
    }
    manifestRaw = await res.json();
  } catch (err) {
    return {
      ok: false,
      errors: [
        {
          path: manifestUrl,
          message: `Error al leer o parsear JSON del manifiesto: ${err instanceof Error ? err.message : String(err)}`,
        },
      ],
    };
  }

  const manifestResult = validateManifest(manifestRaw);
  if (!manifestResult.ok) {
    return { ok: false, errors: manifestResult.errors };
  }

  const manifest = manifestResult.value;
  const allErrors: CourseValidationError[] = [];
  const parsedModules: ParsedCourseModule[] = [];

  const fetchedRaw = await Promise.all(
    manifest.modules.map(async (ref) => {
      try {
        const res = await fetch(resolveAppUrl(ref.path), { cache: 'no-store' });
        if (!res.ok) {
          allErrors.push({
            path: ref.path,
            moduleId: ref.id,
            message: `No se pudo cargar el módulo "${ref.id}" (${res.status} ${res.statusText}).`,
          });
          return { ref, ok: false as const };
        }
        const modRaw = await res.json();
        return { ref, ok: true as const, modRaw };
      } catch (err) {
        allErrors.push({
          path: ref.path,
          moduleId: ref.id,
          message: `Error al parsear JSON del módulo "${ref.id}": ${err instanceof Error ? err.message : String(err)}`,
        });
        return { ref, ok: false as const };
      }
    })
  );

  /**
   * INVARIANT (H-08): Learned kana accumulation (`cumulativeKana`) strictly follows
   * `manifest.modules` and `mod.nodes` ordering. Future CMS editors must validate
   * using this same sequence before saving reordered modules/nodes.
   */
  const cumulativeKana = new Set<string>();
  for (const entry of fetchedRaw) {
    if (!entry.ok) continue;
    const modResult = validateModule(
      entry.modRaw,
      entry.ref.id,
      manifest.defaults,
      cumulativeKana
    );
    if (!modResult.ok) {
      allErrors.push(...modResult.errors);
    } else {
      const mergedUnlockAfter =
        modResult.value.unlockAfter && modResult.value.unlockAfter.length > 0
          ? modResult.value.unlockAfter
          : entry.ref.unlockAfter;
      parsedModules.push({
        ...modResult.value,
        ...(mergedUnlockAfter ? { unlockAfter: mergedUnlockAfter } : {}),
      });
      for (const node of modResult.value.nodes) {
        if (node.type === 'live_srs') {
          for (const item of node.items) {
            cumulativeKana.add(item.kana);
          }
        }
      }
    }
  }

  if (allErrors.length > 0) {
    return { ok: false, errors: allErrors };
  }

  const orderedModules = parsedModules;

  const built = buildParsedCourse(manifest, orderedModules);
  if (!built.ok) {
    return { ok: false, errors: built.errors };
  }

  return { ok: true, course: built.value };
}
