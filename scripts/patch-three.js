import fs from 'node:fs';
import path from 'node:path';

function patchFile(filePath, patches) {
  try {
    if (!fs.existsSync(filePath)) return;
    let content = fs.readFileSync(filePath, 'utf8');
    let changed = false;

    for (const { from, to } of patches) {
      if (content.includes(from)) {
        content = content.replace(from, to);
        changed = true;
      }
    }

    if (changed) {
      fs.writeFileSync(filePath, content, 'utf8');
      console.log(`[patch-three] Patched ${path.relative(process.cwd(), filePath)}`);
    }
  } catch (err) {
    console.warn(`[patch-three] Warning: Failed to patch ${filePath}:`, err?.message || err);
  }
}

function run() {
  try {
    const threeModule = path.resolve('node_modules/three/build/three.module.js');
    const pmremSrc = path.resolve('node_modules/three/src/extras/PMREMGenerator.js');
    const webglProgSrc = path.resolve('node_modules/three/src/renderers/webgl/WebGLProgram.js');
    const threeCoreSrc = path.resolve('node_modules/three/src/Three.Core.js');

    const multiWarnFrom = `		warn( 'WARNING: Multiple instances of Three.js being imported.' );`;
    const multiWarnTo = `		// Suppressed redundant import warning in multi-context / fiber bridges`;

    const pmremVndfFrom = `				float s = 0.5 * (1.0 + V.z);
				t2 = (1.0 - s) * sqrt(1.0 - t1 * t1) + s * t2;

				// Section 4.3: Reprojection onto hemisphere
				vec3 Nh = t1 * T1 + t2 * T2 + sqrt(max(0.0, 1.0 - t1 * t1 - t2 * t2)) * V;`;

    const pmremVndfTo = `				// When V = (0,0,1) in tangent space, s = 1.0 and t1*t1 + t2*t2 == Xi.x.
				// Using direct formulation avoids ANGLE/D3D HLSL constant-folding precision warning (X4122).
				vec3 Nh = vec3(t1, t2, sqrt(max(0.0, 1.0 - Xi.x)));`;

    const pmremDivFrom = `				if (totalWeight > 0.0) {
					prefilteredColor = prefilteredColor / totalWeight;
				}`;

    const pmremDivTo = `				if (totalWeight > 0.0) {
					prefilteredColor = prefilteredColor / max(totalWeight, 0.00001);
				}`;

    const progWarnFrom = `			} else if ( programLog !== '' ) {

				warn( 'WebGLProgram: Program Info Log:', programLog );

			}`;

    const progWarnTo = `			} else if ( programLog !== '' ) {

				const cleanProgramLog = programLog.split( '\\n' ).filter( l => !l.includes( 'X4122' ) && !l.includes( 'cannot be represented accurately in double precision' ) && !l.includes( 'X4008' ) ).join( '\\n' ).trim();
				if ( cleanProgramLog !== '' ) {
					warn( 'WebGLProgram: Program Info Log:', cleanProgramLog );
				}

			}`;

    patchFile(threeModule, [
      { from: pmremVndfFrom, to: pmremVndfTo },
      { from: pmremDivFrom, to: pmremDivTo },
      { from: progWarnFrom, to: progWarnTo },
    ]);

    patchFile(pmremSrc, [
      { from: pmremVndfFrom, to: pmremVndfTo },
      { from: pmremDivFrom, to: pmremDivTo },
    ]);

    patchFile(webglProgSrc, [
      { from: progWarnFrom, to: progWarnTo },
    ]);

    patchFile(threeCoreSrc, [
      { from: multiWarnFrom, to: multiWarnTo },
    ]);
  } catch (err) {
    console.warn('[patch-three] Skipped or encountered error:', err?.message || err);
  }
}

run();
