// Sahne kenarlarını (|x| > ~52) siyaha eritir: three'nin fog chunk'larına dünya-X tabanlı karartma ekler.
// Scene.fog tanımlı olduğu sürece tüm standart materyallere uygulanır. Materyaller derlenmeden ÖNCE çağrılmalı.
import * as THREE from 'three';

export function applyEdgeFade(start = 50, end = 61) {
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = C.fog_pars_vertex.replace('varying float vFogDepth;', 'varying float vFogDepth;\n\tvarying float vEdgeX;');
  C.fog_vertex = C.fog_vertex.replace(
    'vFogDepth = - mvPosition.z;',
    `vFogDepth = - mvPosition.z;
	vec4 edgeWp = vec4( transformed, 1.0 );
	#ifdef USE_INSTANCING
		edgeWp = instanceMatrix * edgeWp;
	#endif
	vEdgeX = ( modelMatrix * edgeWp ).x;`
  );
  C.fog_pars_fragment = C.fog_pars_fragment.replace('varying float vFogDepth;', 'varying float vFogDepth;\n\tvarying float vEdgeX;');
  C.fog_fragment = C.fog_fragment.replace(
    /(gl_FragColor\.rgb = mix\( gl_FragColor\.rgb, fogColor, fogFactor \);)/,
    `$1\n\tgl_FragColor.rgb = mix( gl_FragColor.rgb, vec3( 0.0 ), smoothstep( ${start.toFixed(1)}, ${end.toFixed(1)}, abs( vEdgeX ) ) );`
  );
}
