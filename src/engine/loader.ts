import { CourseValidationError, ParsedCourse, ParsedCourseModule } from '../types/course';
import { buildParsedCourse, validateManifest, validateModule } from './validator';
import { resolveAppUrl } from '../utils/paths';

export type CourseLoadResult =
  | { ok: true; course: ParsedCourse }
  | { ok: false; errors: CourseValidationError[] };

export async function loadCourseFromManifest(
  manifestUrl = '/courses/manifest.json'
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

  await Promise.all(
    manifest.modules.map(async (ref) => {
      try {
        const res = await fetch(resolveAppUrl(ref.path), { cache: 'no-store' });
        if (!res.ok) {
          allErrors.push({
            path: ref.path,
            moduleId: ref.id,
            message: `No se pudo cargar el módulo "${ref.id}" (${res.status} ${res.statusText}).`,
          });
          return;
        }
        const modRaw = await res.json();
        const modResult = validateModule(modRaw, ref.id, manifest.defaults);
        if (!modResult.ok) {
          allErrors.push(...modResult.errors);
        } else {
          parsedModules.push(modResult.value);
        }
      } catch (err) {
        allErrors.push({
          path: ref.path,
          moduleId: ref.id,
          message: `Error al parsear JSON del módulo "${ref.id}": ${err instanceof Error ? err.message : String(err)}`,
        });
      }
    })
  );

  if (allErrors.length > 0) {
    return { ok: false, errors: allErrors };
  }

  // Strictly preserve manifest ordering!
  const byId = new Map(parsedModules.map((m) => [m.id, m]));
  const orderedModules = manifest.modules
    .map((ref) => byId.get(ref.id))
    .filter((m): m is ParsedCourseModule => Boolean(m));

  const built = buildParsedCourse(manifest, orderedModules);
  if (!built.ok) {
    return { ok: false, errors: built.errors };
  }

  return { ok: true, course: built.value };
}
