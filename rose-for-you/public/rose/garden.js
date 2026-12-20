// Parametric flower. Distances are in stem lengths / 4, y is up.
const surface = `
uniform float t;
#define PI 3.14159265
#define S(a,b,x) smoothstep(a,b,x)

float openRose(){return S(2.,12.,t);}

float rise(){return S(9.,16.,t);}
float leave(){return S(23.6,27.45,t);}
float flight(){return S(10.6,19.,t)*(1.-leave());}
float turn(){return -.75+.142*min(t,12.)+.70*rise()+.08*S(16.,23.,t)+1.01*leave()+.06*S(21.,24.,t)+.15*S(26.4,29.,t);}
float tilt(){return .07+1.08*S(3.,14.,t)+.35*rise()-.88*leave();}
vec3 stem(float k){
 return vec3(-.21*sin(k*5.7)+k*.14,-4.25*k,.14*sin(k*6.));
}
vec3 petal(float i,float u,float v){
 float f=(i+.6)/32.;
 float seed=i*9.4;
 float b=S(2.3+4.6*(1.-f),10.7+2.45*(1.-f),t);
 float a=i*2.399963-.44*v+.08*sin(seed)+u*(1.51-.65*f+.13*cos(seed))*(1.05-.18*v);
 float lip=pow(v,5.);
 float w=1.-.39*u*u-.038*exp(-u*u*55.)+.035*sin(u*6.+seed)+.012*sin(15.*u+seed);
 float h=v*w;
 float r=.025+(.03+.26*f)*v+(.09+.40*f)*sin(h*2.6);
 float outR=.013+(.10+1.69*f)*sin(h*1.54)+(.068+.7*f)*lip*w*w+.22*f*h;
 r=mix(r,outR,b)+.11*u*v*(.22+f)+.035*f*lip*sin(11.*u+seed);
 float y=mix((2.03-.23*f)*h,(1.59-.64*f*f)*sin(h*1.65)-(.055+.42*f*f)*lip*w,b);
 y+=lip*(.047*cos(8.*u+seed)+.024*cos(4.*u+seed)+.054*sin(seed))*(.28+f)+.095*u*v;
 return vec3(r*cos(a),y,r*sin(a));
}
vec3 leaf(float j,float u,float v){
 float k=.245+j*.255;
 vec3 start=stem(k);
 float side=mod(j,2.)<.5?1.:-1.;
 float a=.44-j*.41+.12*sin(t*.84+j);
 vec3 dir=vec3(cos(a)*side,0.,sin(a)*side);
 float l=(1.58-.17*j);
 float w=pow(max(sin(v*PI),.0),.92)*(.38-.048*j)*(1.+.023*cos(98.*v));
 vec3 p=start+dir*l*v+vec3(0.,.57*v+.32*sin(3.44*v)+.07*v*sin(t+j),0.);
 p+=vec3(-sin(a)*.6,.84,cos(a)*.6)*u*w+vec3(0.,-.2,.42)*abs(u)*w;
 return p;
}
vec3 world(float i,float u,float v){
 if(i<32.) return petal(i,u,v);
 if(i<33.)return stem(v)+vec3(.047*cos(PI*u),0.,.047*sin(PI*u))*(1.-.95*v+.78*exp(-22.*v));
 if(i<36.)return leaf(i-33.,u,v);
 float a=(i-36.)*1.256637+.33*u*(1.-v);
 float r=.04+.82*v;
 return vec3(cos(a)*r,.12*sin(4.*v)+.2*v-.29*v*openRose(),sin(a)*r);
}

// Follow a fixed position on an unfurling petal, including during the pullback.
vec3 project(vec3 p){
 float a=turn(),b=tilt();
 float sweep=S(14.,22.3,t);
 vec3 target=petal(21.,mix(.25,-.033,sweep),mix(.78,33.5/36.,sweep));
 vec3 center=vec3(0.,.18+.67*S(3.9,9.5,t)+.32*rise()-1.72*leave(),0.);
 p-=mix(center,target,S(11.2,17.8,t)*(1.-leave()));
 p.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*p.xz;
 p.yz=mat2(cos(b),sin(b),-sin(b),cos(b))*p.yz;
 float width=5.09+.63*sin(PI*openRose())+1.05*openRose();
 width*=exp(-1.97*flight()-.48*S(18.,23.65,t)*(1.-leave()));
 float d=10.-p.z;
 return vec3(p.xy*vec2(1.,.5625)*20./(width*d),-p.z*.09);
}
`;
const vertex =
  `#version 300 es
precision highp float;
in vec4 data;
out vec3 coord;
` +
  surface +
  `
void main(){
 coord=data.xyz;
 gl_Position=vec4(project(world(data.x,data.y,data.z)),1.);
}`;
const frag = `#version 300 es
precision highp float;
in vec3 coord;
out vec4 outColor;
uniform sampler2D words;
uniform float t;
uniform int debugMode;
// x: number of phrase tiles in the atlas, y: tile of the recipient's name (-1 when absent)
uniform vec2 uMeta;
// x: English tile, y: swap partner tile, z: French tile, w: Bengali tile (-1 when absent)
uniform vec4 uFeatured;
#define S(a,b,x) smoothstep(a,b,x)
float hash(float v){return fract(sin(v*2.137)*7386.1);}
void main(){
 float i=floor(coord.x+.5),u=coord.y,v=coord.z;
 bool green=i>=32.;
 // Each cell is one complete shaped line. Only the glyphs emit light.
 vec2 rows=vec2(10.,36.);
 if(i==32.) rows=vec2(91.,6.);
 if(i>32.) rows=i<36.?vec2(12.,21.):vec2(7.,9.);
 vec2 st=vec2(.5-.5*u,v);
 if(green)st=vec2(v,.5-.5*u);
 vec2 grid=st*rows;
 vec2 du=dFdx(grid),dv=dFdy(grid);
 float parity=du.x*dv.y-du.y*dv.x;
 vec2 axis=vec2(dv.y,-du.y)*sign(parity);
 float orient=axis.x>0.?1.:-1.;
 vec2 flip=vec2(orient,-sign(parity)*orient);
 float row=floor(grid.y);
 grid.x+=i==21.&&abs(row-33.)<=1.?.336:.35*sin(row*29.+i*73.);
 float col=floor(grid.x);
 float index=row*rows.x+col+i*433.;
 float id=mod(index*37.,uMeta.x);
 if(id==uFeatured.y)id=uFeatured.x;else if(id==uFeatured.x)id=uFeatured.y;
 // Every 17th cell carries the recipient's name on the same petal surface.
 if(uMeta.y>=0.&&mod(index,17.)<.5)id=uMeta.y;
 vec2 f=(fract(grid)-.5)*flip+.5;
 vec2 tile=vec2(mod(id,8.),floor(id/8.));
 vec2 atlasSize=vec2(8.,18.);
 float ink=textureGrad(words,(tile+f)/atlasSize,du*flip/atlasSize,dv*flip/atlasSize).a;
 
 if(debugMode==2){outColor=vec4((floor((row*rows.x+col+2.)/143.)*41.+i+1.)/255.,(id+1.)/255.,(floor(f.x*8.)+8.*floor(f.y*4.))/255.,1.);return;}
 float light=.5+.5*cos(2.4*i+u+1.7);
 float rim=pow(v,8.);
 float fine=textureGrad(words,(tile+fract(vec2(f.x*2.,f.y*2.+.5)))/atlasSize,du*flip*2./atlasSize,dv*flip*2./atlasSize).a;
 fine*=S(.22,.40,abs(f.y-.5));
 float sparkle=pow(.5+.5*sin(index*123.+t*3.1),13.);
 float glint=pow(.5+.5*cos(t*2.6+6.*u+12.*v+i),9.);
 float r=hash(index);
 vec3 tint=mix(vec3(.9,.065,.47),vec3(1.,.16,.28),light);
 tint=mix(tint,mix(vec3(.74,.43,1.),vec3(1.,.72,.47),light),rim*.84);
 float energy=.37+.42*r+.42*v+1.36*rim+.55*pow(abs(u),10.);
 if(green){
   tint=mix(vec3(.03,.80,.57),vec3(.67,1.,.69),.15+.4*light);
   energy=.61+.48*r+.55*pow(abs(u),13.)+.91*exp(-abs(u)*14.);
   if(i==32.) energy=1.38;
 }
 float close=S(13.5,20.,t)*(1.-S(23.6,27.45,t));
 tint=mix(tint,vec3(1.,.85,.68),.37*sparkle+.21*glint+.25*close);
 float flicker=.78+.21*r+.42*sparkle+.29*glint;
 float lum=energy*flicker*mix(1.10,.53,close);
 if(!green){
   lum*=.67+.63*pow(v,5.)+.42*pow(abs(u),6.);
   tint=mix(tint,vec3(1.,.1,.31),.43*(1.-close));
   lum*=1.-.21*(1.-S(0.,9.,i));
 }
 if(!green)lum*=1.+.77*(1.-close)*pow(1.-v,1.8);
 if(i==21.&&id==uFeatured.x&&row==33.){
  tint=mix(tint,vec3(1.,.88,.62),close);
  lum=mix(lum,1.29,close);
 }
 if(i==21.&&id==uFeatured.w)lum=mix(lum,1.13,close);
 if(i==21.&&id==uFeatured.z)lum=mix(lum,1.02,close);
 if(green)lum*=1.25;
 float brightness=1.-close;
 vec3 color=tint*(ink*lum + fine*brightness*lum*.80)*smoothstep(-.7,1.56,t);
 outColor=vec4(color, .47*close+.27);
}
`;
function garden(atlas, random, options = {}) {
  // Phrase count, name tile and the featured phrase ids are uniforms. A
  // customized languages.js therefore needs no shader edits. -1 disables a slot.
  const phraseCount = options.phraseCount > 0 ? options.phraseCount : 143;
  const nameTile = typeof options.nameTile === "number" ? options.nameTile : -1;
  const featured = Object.assign(
    { english: -1, swap: -1, french: -1, bengali: -1 },
    options.featured,
  );
  // q scales the drawing buffer (see setQuality in film.js); the shader works in
  // clip space, so only point sizes (uPx) and the viewport need to follow it.
  let q = options.quality > 0 ? options.quality : 1;
  const layer = document.createElement("canvas");
  layer.width = Math.round(1080 * q);
  layer.height = Math.round(1920 * q);
  // No MSAA and no preserved buffer: the film is drawn into the 2D canvas right
  // after each render, and both options cost a lot of GPU memory on phones.
  const gl = layer.getContext("webgl2", {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    preserveDrawingBuffer: false,
  });
  if (!gl) throw Error("This film requires WebGL 2.");
  function resize(next) {
    q = next;
    layer.width = Math.round(1080 * q);
    layer.height = Math.round(1920 * q);
    gl.viewport(0, 0, layer.width, layer.height);
  }
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(
    gl.TEXTURE_2D,
    gl.TEXTURE_MIN_FILTER,
    gl.LINEAR_MIPMAP_LINEAR,
  );
  // The smaller glints sample actual letter strokes. During the approach the
  // camera resolves their parent glyphs without a switch to a second scene.
  const pVert =
    `#version 300 es
  precision highp float;
  in vec4 data;
  out vec3 radiance;
  out float power;
  uniform float uPx;
  ` +
    surface +
    `
  void main(){
    float i=data.x,u=data.y,v=data.z,r=data.w;
    float phase=fract(r*113.05);
    float loose=1.-S(-1.5,2.45,t+.9*(phase-.42));
    vec3 p=world(i,u,v);
    p+=vec3(cos(728.*r+t),sin(338.*r+t),cos(233.*r-t))*.036*pow(phase,6.)*(1.-flight());
    p+=vec3(sin(r*722.+loose*4.),cos(r*343.-loose*3.),sin(r*122.))*3.*loose*loose;
    vec3 q=project(p);
    float shimmer=pow(.5+.5*sin(4.*t+382.*r),8.);
    float rim=i<32.?pow(v,10.):pow(abs(u),9.);
    float hot=S(.994,1.,r);
    float scale=1.+flight()*.52;
    float level=1.-S(13.,17.5,t)*(1.-leave());
    level+=.32*hot*shimmer*(1.-level);
    vec3 salmon=mix(vec3(1.,.075,.43),vec3(1.,.53,.38),.4+.5*sin(2.4*i+u+1.7));
    vec3 base=i<32.?salmon:vec3(.22,1.,.61);
    radiance=mix(base,vec3(1.,.95,.79),.13+.48*shimmer+.33*hot+.16*rim);
    float density=i<32.?(.13+.23*v+.20*rim)*(.12+1.32*S(0.,19.,i)):.23;
    density*=1.-.68*loose;
    radiance*=level*mix(density*(.5+phase*.73+shimmer),.62+shimmer,hot);
    power=hot;
    gl_PointSize=uPx*scale*(2.16+1.46*phase+1.8*shimmer+hot*(4.+22.*shimmer));
    gl_Position=vec4(q.xy,q.z-.001-.13*loose,1.);
  }`;
  const pFrag = `#version 300 es
  precision highp float;
  in vec3 radiance;
  in float power;
  out vec4 outColor;
  void main(){
   vec2 z=gl_PointCoord*2.-1.;
   float r=length(z);
   float star=exp(-45.*r*r)+pow(max(0.,1.-r),2.)*exp(-abs(z.x*z.y)*116.);
   outColor=vec4(radiance*mix(exp(-4.2*r*r),star,power),0.);
  }`;
  function pass(arr, indices) {
    const prog = gl.createProgram();
    for (const [type, src] of [
      [gl.VERTEX_SHADER, indices ? vertex : pVert],
      [gl.FRAGMENT_SHADER, indices ? frag : pFrag],
    ]) {
      let shader = gl.createShader(type);
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(prog, shader);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(prog));
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    let attr = gl.getAttribLocation(prog, "data");
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(attr);
    gl.vertexAttribPointer(attr, 4, gl.FLOAT, false, 0, 0);

    if (indices) {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(
        gl.ELEMENT_ARRAY_BUFFER,
        new Uint32Array(indices),
        gl.STATIC_DRAW,
      );
    }
    const time = gl.getUniformLocation(prog, "t");
    const debug = gl.getUniformLocation(prog, "debugMode");
    const meta = gl.getUniformLocation(prog, "uMeta");
    const featuredLoc = gl.getUniformLocation(prog, "uFeatured");
    const px = gl.getUniformLocation(prog, "uPx");
    return (t, mode = 0) => {
      gl.useProgram(prog);
      gl.bindVertexArray(vao);
      gl.uniform1f(time, t);
      gl.uniform1i(debug, mode);
      if (px) gl.uniform1f(px, q);
      if (meta) {
        gl.uniform2f(meta, phraseCount, nameTile);
        gl.uniform4f(
          featuredLoc,
          featured.english,
          featured.swap,
          featured.french,
          featured.bengali,
        );
      }
      if (indices) {
        gl.disable(gl.BLEND);
        gl.depthMask(true);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_INT, 0);
      } else {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.depthMask(false);
        gl.drawArrays(gl.POINTS, 0, arr.length / 4);
      }
      return layer;
    };
  }
  const mesh = [],
    indices = [];
  for (let i = 0; i < 41; i++) {
    const base = mesh.length / 4,
      N = 108,
      M = 72;
    for (let y = 0; y <= M; y++)
      for (let x = 0; x <= N; x++) {
        mesh.push(i, (x * 2) / N - 1, y / M, 0);
        const k = base + x + y * (N + 1);
        if (y && x)
          indices.push(k, k - 1, k - N - 1, k - N - 1, k - 1, k - N - 2);
      }
  }
  gl.enable(gl.DEPTH_TEST);
  const pixels = atlas.getContext("2d").getImageData(0, 0, 4096, 2304).data;
  const marks = [];
  for (let i = 0; i < 41; i++) {
    const [nx, ny] =
      i < 32 ? [10, 36] : i === 32 ? [91, 6] : i < 36 ? [12, 21] : [7, 9];
    for (let row = 0; row < ny; row++) {
      const offset =
        i === 21 && abs(row - 33) <= 1 ? 0.336 : 0.35 * sin(row * 29 + i * 73);
      for (let col = 0; col < nx; col++) {
        // Mirror the shader's tile choice so glints also land on the name.
        const linear = row * nx + col + i * 433;
        let id = (linear * 37) % phraseCount;
        if (id === featured.swap) id = featured.english;
        else if (id === featured.english) id = featured.swap;
        if (nameTile >= 0 && linear % 17 === 0) id = nameTile;
        const at = (id % 8) * 512 + Math.floor(id / 8) * 128 * 4096;
        const count = Math.ceil((i < 32 ? (row === 35 ? 90 : 24) : i === 32 ? 19 : 37) * (0.4 + 0.6 * q));
        for (let n = 0; n < count; n++) {
          let x, y;
          do {
            x = Math.floor(512 * random());
            y = Math.floor(128 * random());
          } while (pixels[4 * (at + 4096 * y + x) + 3] < 130);
          let a = (col + (x + 0.5) / 512 - offset) / nx,
            b = (row + (y + 0.5) / 128) / ny;
          if (a >= 0 && a <= 1)
            marks.push(i, 1 - 2 * (i < 32 ? a : b), i < 32 ? b : a, random());
        }
      }
    }
  }
  const base = pass(mesh, indices),
    stars = pass(marks, null);
  window.visibility = (t) => {
    base(t, 2);
    const bytes = new Uint8Array(layer.width * layer.height * 4);
    gl.readPixels(0, 0, layer.width, layer.height, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    return bytes;
  };
  const render = (t, mode = 0) => {
    base(t, mode);
    if (!mode) stars(t, mode);
    return layer;
  };
  render.resize = resize;
  return render;
}
