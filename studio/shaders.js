import { MONITOR } from './config.js?v=82';

function replaceOrThrow(src, find, replacement, label = find) {
  if (!src.includes(find)) throw new Error('Missing Three.js shader patch: ' + label);
  return src.replace(find, replacement);
}
// Shared Three.js shader hooks and custom ShaderMaterial / PhongMaterial factories.

export function createDetailMap(THREE, bias = 0.64) {
  // Keep anisotropic sampling on curved surfaces, with a tunable footprint
  // (0.64 for sharp printed art, 1.0 for woven strap stitching) on one shared program.
  return function detailMap(shader) {
    shader.uniforms.uDetailBias = { value: bias };
    const map = replaceOrThrow(
      THREE.ShaderChunk.map_fragment,
      'texture2D( map, vMapUv )',
      'textureGrad(map, vMapUv, dFdx(vMapUv)*uDetailBias, dFdy(vMapUv)*uDetailBias)'
    );
    shader.fragmentShader =
      'uniform float uDetailBias;\n' +
      replaceOrThrow(shader.fragmentShader, '#include <map_fragment>', map);
  };
}

export function createPrintedMap(THREE, bias = 0.64) {
  const detail = createDetailMap(THREE, bias);
  return function printedMap(shader) {
    detail(shader);
    shader.fragmentShader = replaceOrThrow(
      shader.fragmentShader,
      'diffuseColor *= sampledDiffuseColor;',
      'diffuseColor *= sRGBTransferEOTF(sampledDiffuseColor);'
    );
  };
}

export function createWallMaterial({
  THREE,
  wallDay,
  wallNight,
  wallMix,
  wallRegion,
  furnished,
  nativeAA,
  artworkTexture
}) {
  // Upload the flipped ImageBitmap directly without a 2D OffscreenCanvas copy
  // or mipmap chain; the fallback plaster canvas still uses artworkTexture().
  const roomTexture = (image) => {
    if (!furnished) return artworkTexture(image);
    const texture = new THREE.Texture(image);
    texture.flipY = false;
    texture.generateMipmaps = false;
    texture.minFilter = THREE.LinearFilter;
    texture.anisotropy = 1;
    texture.needsUpdate = true;
    return texture;
  };

  return new THREE.ShaderMaterial({
    uniforms: {
      day: { value: roomTexture(wallDay) },
      night: { value: roomTexture(wallNight) },
      amount: wallMix,
      region: { value: wallRegion }
    },
    vertexShader: `varying vec2 wallUV;
      uniform vec4 region;
      void main(){
        wallUV=(position.xy-region.xy)*region.zw;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `uniform sampler2D day,night;
      uniform float amount;
      varying vec2 wallUV;
      void main(){
        vec4 c=amount>=.999?texture2D(day,wallUV):amount<=.001?texture2D(night,wallUV):mix(texture2D(night,wallUV),texture2D(day,wallUV),amount);
        ${nativeAA ? 'gl_FragColor=c;' : 'gl_FragColor=sRGBTransferEOTF(c);\n#include <colorspace_fragment>'}
      }`
  });
}

export function createDeskMaterial(THREE, deskEnv) {
  // Match the flat matte RoomEnvironment IBL analytically instead of sampling
  // cubeUV PMREM on every desk pixel.
  const material = new THREE.MeshPhongMaterial({
    shininess: 10,
    specular: 0x111111,
    vertexColors: true
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uDeskEnv = deskEnv;
    shader.fragmentShader =
      'uniform float uDeskEnv;\n' +
      replaceOrThrow(
        shader.fragmentShader,
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
      {
        float ndv=clamp(dot(geometryNormal,geometryViewDir),0.,1.);
        float fr=.028+.12*pow(1.-ndv,3.);
        reflectedLight.indirectDiffuse+=diffuseColor.rgb*(uDeskEnv*1.6);
        reflectedLight.indirectSpecular+=vec3(uDeskEnv*fr);
      }`
      );
  };
  return material;
}

export function createScreenMaterial(THREE, initialSlide) {
  // A broad studio window reflected in the glass. Project the view ray in world
  // space so parallax moves the reflection without repainting the slide atlas.
  return new THREE.ShaderMaterial({
    toneMapped: false,
    uniforms: {
      daylight: { value: 1 },
      slide: { value: initialSlide },
      coveredFrom: { value: 1 }
    },
    vertexShader: `varying vec3 surface;
      varying vec2 coords;
      void main(){
        coords=uv;
        surface=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(surface,1.);
      }`,
    fragmentShader: `varying vec3 surface;
      varying vec2 coords;
      uniform sampler2D slide;
      uniform float daylight,coveredFrom;
      void main(){
        // The DOM panel covers this area. Keep the bezel and the edges of the
        // cutout rendered so the strap and the moving card can cross the glass.
        if(coords.x>coveredFrom && coords.x<.996 && coords.y>.005 && coords.y<.995){
          gl_FragColor=sRGBTransferEOTF(texture2D(slide,coords));
          #include <colorspace_fragment>
          return;
        }
        vec3 ray=reflect(normalize(surface-cameraPosition),vec3(0.,0.,1.));
        vec2 p=surface.xy+ray.xy*(2.1/max(.1,ray.z));
        float u=p.x+.34*p.y;
        float pane=smoothstep(.65,1.15,u)*(1.-smoothstep(1.85,2.4,u));
        float gap=smoothstep(.012,.09,abs(u-1.54));
        float light=pane*(.68+.32*gap)*smoothstep(.28,1.9,p.y);
        float glint=.18*pow(1.-ray.z,2.);
        // Restore local contrast lost to mip filtering without outlining glyphs.
        vec3 ink=sRGBTransferEOTF(texture2D(slide,coords,-.72)).rgb;
        vec3 average=sRGBTransferEOTF(texture2D(slide,coords,.45)).rgb;
        vec3 limit=min(ink,1.-ink)*.24;
        vec3 base=ink+clamp(.26*(ink-average),-limit,limit);
        // Integrate the display boundary over each pixel. A narrow inset leaves
        // the outermost geometry entirely in the dark bezel even during motion.
        vec2 distanceToEdge=min(coords,1.-coords)*vec2(${MONITOR.displayWidth},${MONITOR.displayHeight});
        vec2 footprint=fwidth(coords)*vec2(${MONITOR.displayWidth},${MONITOR.displayHeight});
        vec2 coverage=clamp((distanceToEdge-.0025)/max(footprint, vec2(1e-5))+.5,0.,1.);
        // Keep reflections on the glass without washing out dark letter strokes.
        float reflection=glint+light*mix(.024,.064,daylight);
        reflection*=.32+.68*smoothstep(.015,.14,dot(base,vec3(.21,.72,.07)));
        vec3 panel=mix(base,vec3(.9,.94,1.),reflection);
        gl_FragColor=vec4(mix(vec3(.018,.019,.021),panel,coverage.x*coverage.y),1.);
        #include <colorspace_fragment>
      }`
  });
}

export function createResolveQuad(THREE, motionTexture) {
  const quad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: {
        image: { value: motionTexture },
        moving: { value: false },
        display: { value: new THREE.Vector4() }
      },
      depthTest: false,
      depthWrite: false,
      vertexShader: `varying vec2 texCoord;
      void main(){texCoord=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `uniform sampler2D image;
      uniform bool moving;
      uniform vec4 display;
      varying vec2 texCoord;
      void main(){
        // Filter the four samples in linear light, preserving coverage at the silhouette.
        // At exactly 2x a bilinear lookup lands between all four source texels.
        vec4 pixel=texture2D(image,texCoord);
        // Smooth silhouette steps outside the text area, including transparent edges.
        vec2 pos=gl_FragCoord.xy;
        if(moving&&(pos.x<display.x||pos.y<display.y||pos.x>display.z||pos.y>display.w)){
          vec2 stepUV=1./vec2(textureSize(image,0));
          vec4 nw=textureLod(image,texCoord-.5*stepUV,0.);
          vec4 se=textureLod(image,texCoord+.5*stepUV,0.);
          vec4 ne=textureLod(image,texCoord+.5*vec2(stepUV.x,-stepUV.y),0.);
          vec4 sw=textureLod(image,texCoord+.5*vec2(-stepUV.x,stepUV.y),0.);
          vec4 delta=abs(nw-se)+abs(ne-sw);
          float contrast=max(max(delta.r,delta.b),max(delta.g,delta.a));
          pixel=mix(pixel,.25*(nw+se+ne+sw),.83*smoothstep(.008,.15,contrast));
        }
        gl_FragColor=vec4(pixel.rgb/max(pixel.a,0.0001),pixel.a);
        #include <colorspace_fragment>
        gl_FragColor.rgb*=pixel.a;
      }`
    })
  );
  quad.frustumCulled = false;
  return quad;
}
