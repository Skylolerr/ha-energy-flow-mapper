/**
 * @license
 * Copyright 2019 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */
const e=globalThis,t=e.ShadowRoot&&(void 0===e.ShadyCSS||e.ShadyCSS.nativeShadow)&&"adoptedStyleSheets"in Document.prototype&&"replace"in CSSStyleSheet.prototype,s=Symbol(),r=new WeakMap;let n=class{constructor(e,t,r){if(this._$cssResult$=!0,r!==s)throw Error("CSSResult is not constructable. Use `unsafeCSS` or `css` instead.");this.cssText=e,this.t=t}get styleSheet(){let e=this.o;const s=this.t;if(t&&void 0===e){const t=void 0!==s&&1===s.length;t&&(e=r.get(s)),void 0===e&&((this.o=e=new CSSStyleSheet).replaceSync(this.cssText),t&&r.set(s,e))}return e}toString(){return this.cssText}};const i=(e,...t)=>{const r=1===e.length?e[0]:t.reduce((t,s,r)=>t+(e=>{if(!0===e._$cssResult$)return e.cssText;if("number"==typeof e)return e;throw Error("Value passed to 'css' function must be a 'css' function result: "+e+". Use 'unsafeCSS' to pass non-literal values, but take care to ensure page security.")})(s)+e[r+1],e[0]);return new n(r,e,s)},o=t?e=>e:e=>e instanceof CSSStyleSheet?(e=>{let t="";for(const s of e.cssRules)t+=s.cssText;return(e=>new n("string"==typeof e?e:e+"",void 0,s))(t)})(e):e,{is:a,defineProperty:l,getOwnPropertyDescriptor:u,getOwnPropertyNames:c,getOwnPropertySymbols:d,getPrototypeOf:_}=Object,h=globalThis,p=h.trustedTypes,m=p?p.emptyScript:"",g=h.reactiveElementPolyfillSupport,f=(e,t)=>e,v={toAttribute(e,t){switch(t){case Boolean:e=e?m:null;break;case Object:case Array:e=null==e?e:JSON.stringify(e)}return e},fromAttribute(e,t){let s=e;switch(t){case Boolean:s=null!==e;break;case Number:s=null===e?null:Number(e);break;case Object:case Array:try{s=JSON.parse(e)}catch(e){s=null}}return s}},b=(e,t)=>!a(e,t),w={attribute:!0,type:String,converter:v,reflect:!1,useDefault:!1,hasChanged:b};
/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */Symbol.metadata??=Symbol("metadata"),h.litPropertyMetadata??=new WeakMap;let y=class extends HTMLElement{static addInitializer(e){this._$Ei(),(this.l??=[]).push(e)}static get observedAttributes(){return this.finalize(),this._$Eh&&[...this._$Eh.keys()]}static createProperty(e,t=w){if(t.state&&(t.attribute=!1),this._$Ei(),this.prototype.hasOwnProperty(e)&&((t=Object.create(t)).wrapped=!0),this.elementProperties.set(e,t),!t.noAccessor){const s=Symbol(),r=this.getPropertyDescriptor(e,s,t);void 0!==r&&l(this.prototype,e,r)}}static getPropertyDescriptor(e,t,s){const{get:r,set:n}=u(this.prototype,e)??{get(){return this[t]},set(e){this[t]=e}};return{get:r,set(t){const i=r?.call(this);n?.call(this,t),this.requestUpdate(e,i,s)},configurable:!0,enumerable:!0}}static getPropertyOptions(e){return this.elementProperties.get(e)??w}static _$Ei(){if(this.hasOwnProperty(f("elementProperties")))return;const e=_(this);e.finalize(),void 0!==e.l&&(this.l=[...e.l]),this.elementProperties=new Map(e.elementProperties)}static finalize(){if(this.hasOwnProperty(f("finalized")))return;if(this.finalized=!0,this._$Ei(),this.hasOwnProperty(f("properties"))){const e=this.properties,t=[...c(e),...d(e)];for(const s of t)this.createProperty(s,e[s])}const e=this[Symbol.metadata];if(null!==e){const t=litPropertyMetadata.get(e);if(void 0!==t)for(const[e,s]of t)this.elementProperties.set(e,s)}this._$Eh=new Map;for(const[e,t]of this.elementProperties){const s=this._$Eu(e,t);void 0!==s&&this._$Eh.set(s,e)}this.elementStyles=this.finalizeStyles(this.styles)}static finalizeStyles(e){const t=[];if(Array.isArray(e)){const s=new Set(e.flat(1/0).reverse());for(const e of s)t.unshift(o(e))}else void 0!==e&&t.push(o(e));return t}static _$Eu(e,t){const s=t.attribute;return!1===s?void 0:"string"==typeof s?s:"string"==typeof e?e.toLowerCase():void 0}constructor(){super(),this._$Ep=void 0,this.isUpdatePending=!1,this.hasUpdated=!1,this._$Em=null,this._$Ev()}_$Ev(){this._$ES=new Promise(e=>this.enableUpdating=e),this._$AL=new Map,this._$E_(),this.requestUpdate(),this.constructor.l?.forEach(e=>e(this))}addController(e){(this._$EO??=new Set).add(e),void 0!==this.renderRoot&&this.isConnected&&e.hostConnected?.()}removeController(e){this._$EO?.delete(e)}_$E_(){const e=new Map,t=this.constructor.elementProperties;for(const s of t.keys())this.hasOwnProperty(s)&&(e.set(s,this[s]),delete this[s]);e.size>0&&(this._$Ep=e)}createRenderRoot(){const s=this.shadowRoot??this.attachShadow(this.constructor.shadowRootOptions);return((s,r)=>{if(t)s.adoptedStyleSheets=r.map(e=>e instanceof CSSStyleSheet?e:e.styleSheet);else for(const t of r){const r=document.createElement("style"),n=e.litNonce;void 0!==n&&r.setAttribute("nonce",n),r.textContent=t.cssText,s.appendChild(r)}})(s,this.constructor.elementStyles),s}connectedCallback(){this.renderRoot??=this.createRenderRoot(),this.enableUpdating(!0),this._$EO?.forEach(e=>e.hostConnected?.())}enableUpdating(e){}disconnectedCallback(){this._$EO?.forEach(e=>e.hostDisconnected?.())}attributeChangedCallback(e,t,s){this._$AK(e,s)}_$ET(e,t){const s=this.constructor.elementProperties.get(e),r=this.constructor._$Eu(e,s);if(void 0!==r&&!0===s.reflect){const n=(void 0!==s.converter?.toAttribute?s.converter:v).toAttribute(t,s.type);this._$Em=e,null==n?this.removeAttribute(r):this.setAttribute(r,n),this._$Em=null}}_$AK(e,t){const s=this.constructor,r=s._$Eh.get(e);if(void 0!==r&&this._$Em!==r){const e=s.getPropertyOptions(r),n="function"==typeof e.converter?{fromAttribute:e.converter}:void 0!==e.converter?.fromAttribute?e.converter:v;this._$Em=r;const i=n.fromAttribute(t,e.type);this[r]=i??this._$Ej?.get(r)??i,this._$Em=null}}requestUpdate(e,t,s,r=!1,n){if(void 0!==e){const i=this.constructor;if(!1===r&&(n=this[e]),s??=i.getPropertyOptions(e),!((s.hasChanged??b)(n,t)||s.useDefault&&s.reflect&&n===this._$Ej?.get(e)&&!this.hasAttribute(i._$Eu(e,s))))return;this.C(e,t,s)}!1===this.isUpdatePending&&(this._$ES=this._$EP())}C(e,t,{useDefault:s,reflect:r,wrapped:n},i){s&&!(this._$Ej??=new Map).has(e)&&(this._$Ej.set(e,i??t??this[e]),!0!==n||void 0!==i)||(this._$AL.has(e)||(this.hasUpdated||s||(t=void 0),this._$AL.set(e,t)),!0===r&&this._$Em!==e&&(this._$Eq??=new Set).add(e))}async _$EP(){this.isUpdatePending=!0;try{await this._$ES}catch(e){Promise.reject(e)}const e=this.scheduleUpdate();return null!=e&&await e,!this.isUpdatePending}scheduleUpdate(){return this.performUpdate()}performUpdate(){if(!this.isUpdatePending)return;if(!this.hasUpdated){if(this.renderRoot??=this.createRenderRoot(),this._$Ep){for(const[e,t]of this._$Ep)this[e]=t;this._$Ep=void 0}const e=this.constructor.elementProperties;if(e.size>0)for(const[t,s]of e){const{wrapped:e}=s,r=this[t];!0!==e||this._$AL.has(t)||void 0===r||this.C(t,void 0,s,r)}}let e=!1;const t=this._$AL;try{e=this.shouldUpdate(t),e?(this.willUpdate(t),this._$EO?.forEach(e=>e.hostUpdate?.()),this.update(t)):this._$EM()}catch(t){throw e=!1,this._$EM(),t}e&&this._$AE(t)}willUpdate(e){}_$AE(e){this._$EO?.forEach(e=>e.hostUpdated?.()),this.hasUpdated||(this.hasUpdated=!0,this.firstUpdated(e)),this.updated(e)}_$EM(){this._$AL=new Map,this.isUpdatePending=!1}get updateComplete(){return this.getUpdateComplete()}getUpdateComplete(){return this._$ES}shouldUpdate(e){return!0}update(e){this._$Eq&&=this._$Eq.forEach(e=>this._$ET(e,this[e])),this._$EM()}updated(e){}firstUpdated(e){}};y.elementStyles=[],y.shadowRootOptions={mode:"open"},y[f("elementProperties")]=new Map,y[f("finalized")]=new Map,g?.({ReactiveElement:y}),(h.reactiveElementVersions??=[]).push("2.1.2");
/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */
const k=globalThis,$=e=>e,x=k.trustedTypes,S=x?x.createPolicy("lit-html",{createHTML:e=>e}):void 0,z="$lit$",E=`lit$${Math.random().toFixed(9).slice(2)}$`,A="?"+E,C=`<${A}>`,M=document,q=()=>M.createComment(""),L=e=>null===e||"object"!=typeof e&&"function"!=typeof e,D=Array.isArray,T="[ \t\n\f\r]",H=/<(?:(!--|\/[^a-zA-Z])|(\/?[a-zA-Z][^>\s]*)|(\/?$))/g,N=/-->/g,P=/>/g,j=RegExp(`>|${T}(?:([^\\s"'>=/]+)(${T}*=${T}*(?:[^ \t\n\f\r"'\`<>=]|("|')|))|$)`,"g"),I=/'/g,R=/"/g,G=/^(?:script|style|textarea|title)$/i,F=e=>(t,...s)=>({_$litType$:e,strings:t,values:s}),B=F(1),O=F(2),Z=Symbol.for("lit-noChange"),U=Symbol.for("lit-nothing"),W=new WeakMap,V=M.createTreeWalker(M,129);function K(e,t){if(!D(e)||!e.hasOwnProperty("raw"))throw Error("invalid template strings array");return void 0!==S?S.createHTML(t):t}const Q=(e,t)=>{const s=e.length-1,r=[];let n,i=2===t?"<svg>":3===t?"<math>":"",o=H;for(let t=0;t<s;t++){const s=e[t];let a,l,u=-1,c=0;for(;c<s.length&&(o.lastIndex=c,l=o.exec(s),null!==l);)c=o.lastIndex,o===H?"!--"===l[1]?o=N:void 0!==l[1]?o=P:void 0!==l[2]?(G.test(l[2])&&(n=RegExp("</"+l[2],"g")),o=j):void 0!==l[3]&&(o=j):o===j?">"===l[0]?(o=n??H,u=-1):void 0===l[1]?u=-2:(u=o.lastIndex-l[2].length,a=l[1],o=void 0===l[3]?j:'"'===l[3]?R:I):o===R||o===I?o=j:o===N||o===P?o=H:(o=j,n=void 0);const d=o===j&&e[t+1].startsWith("/>")?" ":"";i+=o===H?s+C:u>=0?(r.push(a),s.slice(0,u)+z+s.slice(u)+E+d):s+E+(-2===u?t:d)}return[K(e,i+(e[s]||"<?>")+(2===t?"</svg>":3===t?"</math>":"")),r]};class J{constructor({strings:e,_$litType$:t},s){let r;this.parts=[];let n=0,i=0;const o=e.length-1,a=this.parts,[l,u]=Q(e,t);if(this.el=J.createElement(l,s),V.currentNode=this.el.content,2===t||3===t){const e=this.el.content.firstChild;e.replaceWith(...e.childNodes)}for(;null!==(r=V.nextNode())&&a.length<o;){if(1===r.nodeType){if(r.hasAttributes())for(const e of r.getAttributeNames())if(e.endsWith(z)){const t=u[i++],s=r.getAttribute(e).split(E),o=/([.?@])?(.*)/.exec(t);a.push({type:1,index:n,name:o[2],strings:s,ctor:"."===o[1]?se:"?"===o[1]?re:"@"===o[1]?ne:te}),r.removeAttribute(e)}else e.startsWith(E)&&(a.push({type:6,index:n}),r.removeAttribute(e));if(G.test(r.tagName)){const e=r.textContent.split(E),t=e.length-1;if(t>0){r.textContent=x?x.emptyScript:"";for(let s=0;s<t;s++)r.append(e[s],q()),V.nextNode(),a.push({type:2,index:++n});r.append(e[t],q())}}}else if(8===r.nodeType)if(r.data===A)a.push({type:2,index:n});else{let e=-1;for(;-1!==(e=r.data.indexOf(E,e+1));)a.push({type:7,index:n}),e+=E.length-1}n++}}static createElement(e,t){const s=M.createElement("template");return s.innerHTML=e,s}}function Y(e,t,s=e,r){if(t===Z)return t;let n=void 0!==r?s._$Co?.[r]:s._$Cl;const i=L(t)?void 0:t._$litDirective$;return n?.constructor!==i&&(n?._$AO?.(!1),void 0===i?n=void 0:(n=new i(e),n._$AT(e,s,r)),void 0!==r?(s._$Co??=[])[r]=n:s._$Cl=n),void 0!==n&&(t=Y(e,n._$AS(e,t.values),n,r)),t}class X{constructor(e,t){this._$AV=[],this._$AN=void 0,this._$AD=e,this._$AM=t}get parentNode(){return this._$AM.parentNode}get _$AU(){return this._$AM._$AU}u(e){const{el:{content:t},parts:s}=this._$AD,r=(e?.creationScope??M).importNode(t,!0);V.currentNode=r;let n=V.nextNode(),i=0,o=0,a=s[0];for(;void 0!==a;){if(i===a.index){let t;2===a.type?t=new ee(n,n.nextSibling,this,e):1===a.type?t=new a.ctor(n,a.name,a.strings,this,e):6===a.type&&(t=new ie(n,this,e)),this._$AV.push(t),a=s[++o]}i!==a?.index&&(n=V.nextNode(),i++)}return V.currentNode=M,r}p(e){let t=0;for(const s of this._$AV)void 0!==s&&(void 0!==s.strings?(s._$AI(e,s,t),t+=s.strings.length-2):s._$AI(e[t])),t++}}class ee{get _$AU(){return this._$AM?._$AU??this._$Cv}constructor(e,t,s,r){this.type=2,this._$AH=U,this._$AN=void 0,this._$AA=e,this._$AB=t,this._$AM=s,this.options=r,this._$Cv=r?.isConnected??!0}get parentNode(){let e=this._$AA.parentNode;const t=this._$AM;return void 0!==t&&11===e?.nodeType&&(e=t.parentNode),e}get startNode(){return this._$AA}get endNode(){return this._$AB}_$AI(e,t=this){e=Y(this,e,t),L(e)?e===U||null==e||""===e?(this._$AH!==U&&this._$AR(),this._$AH=U):e!==this._$AH&&e!==Z&&this._(e):void 0!==e._$litType$?this.$(e):void 0!==e.nodeType?this.T(e):(e=>D(e)||"function"==typeof e?.[Symbol.iterator])(e)?this.k(e):this._(e)}O(e){return this._$AA.parentNode.insertBefore(e,this._$AB)}T(e){this._$AH!==e&&(this._$AR(),this._$AH=this.O(e))}_(e){this._$AH!==U&&L(this._$AH)?this._$AA.nextSibling.data=e:this.T(M.createTextNode(e)),this._$AH=e}$(e){const{values:t,_$litType$:s}=e,r="number"==typeof s?this._$AC(e):(void 0===s.el&&(s.el=J.createElement(K(s.h,s.h[0]),this.options)),s);if(this._$AH?._$AD===r)this._$AH.p(t);else{const e=new X(r,this),s=e.u(this.options);e.p(t),this.T(s),this._$AH=e}}_$AC(e){let t=W.get(e.strings);return void 0===t&&W.set(e.strings,t=new J(e)),t}k(e){D(this._$AH)||(this._$AH=[],this._$AR());const t=this._$AH;let s,r=0;for(const n of e)r===t.length?t.push(s=new ee(this.O(q()),this.O(q()),this,this.options)):s=t[r],s._$AI(n),r++;r<t.length&&(this._$AR(s&&s._$AB.nextSibling,r),t.length=r)}_$AR(e=this._$AA.nextSibling,t){for(this._$AP?.(!1,!0,t);e!==this._$AB;){const t=$(e).nextSibling;$(e).remove(),e=t}}setConnected(e){void 0===this._$AM&&(this._$Cv=e,this._$AP?.(e))}}class te{get tagName(){return this.element.tagName}get _$AU(){return this._$AM._$AU}constructor(e,t,s,r,n){this.type=1,this._$AH=U,this._$AN=void 0,this.element=e,this.name=t,this._$AM=r,this.options=n,s.length>2||""!==s[0]||""!==s[1]?(this._$AH=Array(s.length-1).fill(new String),this.strings=s):this._$AH=U}_$AI(e,t=this,s,r){const n=this.strings;let i=!1;if(void 0===n)e=Y(this,e,t,0),i=!L(e)||e!==this._$AH&&e!==Z,i&&(this._$AH=e);else{const r=e;let o,a;for(e=n[0],o=0;o<n.length-1;o++)a=Y(this,r[s+o],t,o),a===Z&&(a=this._$AH[o]),i||=!L(a)||a!==this._$AH[o],a===U?e=U:e!==U&&(e+=(a??"")+n[o+1]),this._$AH[o]=a}i&&!r&&this.j(e)}j(e){e===U?this.element.removeAttribute(this.name):this.element.setAttribute(this.name,e??"")}}class se extends te{constructor(){super(...arguments),this.type=3}j(e){this.element[this.name]=e===U?void 0:e}}class re extends te{constructor(){super(...arguments),this.type=4}j(e){this.element.toggleAttribute(this.name,!!e&&e!==U)}}class ne extends te{constructor(e,t,s,r,n){super(e,t,s,r,n),this.type=5}_$AI(e,t=this){if((e=Y(this,e,t,0)??U)===Z)return;const s=this._$AH,r=e===U&&s!==U||e.capture!==s.capture||e.once!==s.once||e.passive!==s.passive,n=e!==U&&(s===U||r);r&&this.element.removeEventListener(this.name,this,s),n&&this.element.addEventListener(this.name,this,e),this._$AH=e}handleEvent(e){"function"==typeof this._$AH?this._$AH.call(this.options?.host??this.element,e):this._$AH.handleEvent(e)}}class ie{constructor(e,t,s){this.element=e,this.type=6,this._$AN=void 0,this._$AM=t,this.options=s}get _$AU(){return this._$AM._$AU}_$AI(e){Y(this,e)}}const oe=k.litHtmlPolyfillSupport;oe?.(J,ee),(k.litHtmlVersions??=[]).push("3.3.3");const ae=globalThis;
/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */let le=class extends y{constructor(){super(...arguments),this.renderOptions={host:this},this._$Do=void 0}createRenderRoot(){const e=super.createRenderRoot();return this.renderOptions.renderBefore??=e.firstChild,e}update(e){const t=this.render();this.hasUpdated||(this.renderOptions.isConnected=this.isConnected),super.update(e),this._$Do=((e,t,s)=>{const r=s?.renderBefore??t;let n=r._$litPart$;if(void 0===n){const e=s?.renderBefore??null;r._$litPart$=n=new ee(t.insertBefore(q(),e),e,void 0,s??{})}return n._$AI(e),n})(t,this.renderRoot,this.renderOptions)}connectedCallback(){super.connectedCallback(),this._$Do?.setConnected(!0)}disconnectedCallback(){super.disconnectedCallback(),this._$Do?.setConnected(!1)}render(){return Z}};le._$litElement$=!0,le.finalized=!0,ae.litElementHydrateSupport?.({LitElement:le});const ue=ae.litElementPolyfillSupport;ue?.({LitElement:le}),(ae.litElementVersions??=[]).push("4.2.2");let ce=class{constructor(e){}get _$AU(){return this._$AM._$AU}_$AT(e,t,s){this._$Ct=e,this._$AM=t,this._$Ci=s}_$AS(e,t){return this.update(e,t)}update(e,t){return this.render(...t)}};
/**
 * @license
 * Copyright 2020 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const de={},_e=(e=>(...t)=>({_$litDirective$:e,values:t}))(class extends ce{constructor(){super(...arguments),this.key=U}render(e,t){return this.key=e,t}update(e,[t,s]){return t!==this.key&&(((e,t=de)=>{e._$AH=t;
/**
 * @license
 * Copyright 2021 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */})(e),this.key=t),s}}),he={type:"grid",stat_energy_from:null,stat_energy_to:null,stat_cost:null,entity_energy_price:null,number_energy_price:null,stat_compensation:null,entity_energy_price_export:null,number_energy_price_export:null,cost_adjustment_day:0},pe={type:"water",stat_energy_from:null,stat_cost:null,entity_energy_price:null,number_energy_price:null};function me(e,t,s){const r="string"==typeof s?s.trim():s;r?e[t]=r:delete e[t]}const ge=new Set(["create_group","rename_group","set_group","dissolve_group","move_group"]);function fe(e){return"assign_source"===e.type||"unassign_source"===e.type||"set_source_rate"===e.type}function ve(e){return fe(e)?null:"use_as_home_meter"===e.type?"electricity":e.kind??"electricity"}function be(e,t,s,r="electricity"){const n=structuredClone(e),i=structuredClone(t);for(const e of s){if(fe(e)){Xe(i,e);continue}if(ve(e)!==r||ge.has(e.type))continue;if(!("stat"in e))continue;const t=n.findIndex(t=>t.stat_consumption===e.stat);if("add"===e.type){if(-1!==t)continue;const s={stat_consumption:e.stat};me(s,"stat_rate",e.stat_rate),me(s,"name",e.name),me(s,"included_in_stat",e.parent),n.push(s);continue}if(-1!==t)if("move"===e.type)me(n[t],"included_in_stat",e.parent);else if("rename"===e.type)me(n[t],"name",e.name);else if("set_rate"===e.type)me(n[t],"stat_rate",e.stat_rate);else if("remove"===e.type||"use_as_home_meter"===e.type){if("use_as_home_meter"===e.type){if(i.some(e=>"home"===e.type))continue;const s=n[t];i.push({type:"home",stat_energy_to:e.stat,...s.stat_rate?{stat_rate:s.stat_rate}:{},...s.name?{name:s.name}:{}})}const[s]=n.splice(t,1),r=new Set(n.map(e=>e.stat_consumption));for(const t of n)if(t.included_in_stat===e.stat){const e=s.included_in_stat;me(t,"included_in_stat",void 0!==e&&r.has(e)&&e!==t.stat_consumption?e:void 0)}}}return{devices:n,sources:i}}function we(e){const t=new Map;for(const s of e)t.has(s.stat_consumption)||t.set(s.stat_consumption,{stat:s.stat_consumption,device:s,children:[],problem:null});const s=function(e){const t=new Map;for(const s of e)t.has(s.stat_consumption)||t.set(s.stat_consumption,s.included_in_stat??null);return t}(e),r=function(e){const t=new Set,s=new Set;for(const r of e.keys()){const n=[],i=new Map;let o=r;for(;null!==o&&e.has(o)&&!s.has(o);){const s=i.get(o);if(void 0!==s){n.slice(s).forEach(e=>t.add(e));break}i.set(o,n.length),n.push(o),o=e.get(o)??null}n.forEach(e=>s.add(e))}return t}(s),n=[];for(const[e,i]of t){const o=s.get(e)??null;r.has(e)?(i.problem="cycle",n.push(i)):null===o?n.push(i):t.has(o)?t.get(o).children.push(i):(i.problem="missing_parent",n.push(i))}return n}function ye(e){return e.flatMap(e=>[e,...ye(e.children)])}function ke(e,t){const s=new Map;for(const t of e)s.has(t.stat_consumption)||s.set(t.stat_consumption,t.included_in_stat??null);const r=[];let n=s.get(t)??null;for(;null!==n&&s.has(n)&&n!==t&&!r.includes(n);)r.push(n),n=s.get(n)??null;return r}function $e(e,t,s){const r=e.map(e=>e.stat_consumption);return Object.fromEntries(Object.entries(t).map(([e,t])=>[e,r.includes(t)?t:r.find(e=>((e,t)=>{const r=new Set([e]);let n=s.get(e);for(;void 0!==n&&!r.has(n)&&n!==t;)r.add(n),n=s.get(n);return n===t})(e,t))??t]))}function xe(e,t){const s=new Set([t]);let r=!0;for(;r;){r=!1;for(const t of e){const e=t.included_in_stat;e&&s.has(e)&&!s.has(t.stat_consumption)&&(s.add(t.stat_consumption),r=!0)}}return s}function Se(e,t,s){const r=e.find(e=>e.stat_consumption===t);return void 0!==r&&((r.included_in_stat??null)!==s&&(null===s||!xe(e,t).has(s)))}function ze(e,t,s,r){const n=new Set(e.map(e=>e.stat_consumption));return t.filter(t=>t.kind===r&&!(e=>s.some(t=>t.kind===e.kind&&t.stat===e.stat&&t.parent===e.parent))(t)&&n.has(t.stat)&&n.has(t.parent)&&!xe(e,t.parent).has(t.stat)&&Se(e,t.stat,t.parent))}function Ee(e,t){return e.map(e=>e.stat_consumption).filter(s=>Se(e,t,s))}function Ae(e,t,s=!1){const r=new Map,n=new Set;for(const s of e){const e=s.stat_consumption,i=t[e],o=s.name||(i?.energy_entity_name?i.energy_name:null);if(!o)continue;s.name&&n.add(e);const a=r.get(o)??new Set;a.add(e),r.set(o,a)}const i=new Set;for(const e of r.values()){const r=[...e].filter(e=>!n.has(e)),o=!s||r.length<e.size||new Set(r.map(e=>t[e]?.energy_entity_name??null)).size>1;if(e.size>1&&o)for(const t of e)n.has(t)||i.add(t)}return i}const Ce={mW:.001,W:1,kW:1e3,MW:1e6,GW:1e9,TW:1e12},Me=3.785411784,qe={"mL/s":.06,"L/s":60,"L/min":1,"L/h":1/60,"m³/s":6e4,"m³/min":1e3,"m³/h":1e3/60,"ft³/min":28.316846592,"gal/min":Me,"gal/h":Me/60,"gal/d":Me/1440};function Le(e,t,s,r){const n=t?e.states[t]:void 0;if(void 0===n)return null;const i=Number.parseFloat(n.state),o=s[n.attributes.unit_of_measurement??r];return Number.isFinite(i)&&void 0!==o?i*o:null}function De(e,t){return Le(e,t,Ce,"W")}function Te(e,t,s){return"electricity"===s?De(e,t):function(e,t){return Le(e,t,qe,"L/min")}(e,t)}function He(e){return"string"==typeof e&&e?e:void 0}function Ne(e,t,s){const r=t?function(e,t,s="electricity"){const r=He(t.stat_rate);if(void 0!==r)return Te(e,r,s);const n=t.power_config??{},i=He(n.stat_rate);if(void 0!==i)return Te(e,i,s);const o=He(n.stat_rate_inverted);if(void 0!==o){const t=Te(e,o,s);return null===t||0===t?t:-t}const a=Te(e,He(n.stat_rate_from),s),l=Te(e,He(n.stat_rate_to),s);return null===a||null===l?null:a-l}(e,t,"water"===s?"water":"electricity"):null;if(null===r)return null;switch(s){case"import":case"discharge":case"production":case"from_grid":case"from_solar":case"to_home":case"to_grid":return Math.max(r,0);case"export":case"charge":return Math.max(-r,0);case"home":case"water":return 0===r?0:r;default:return null}}function Pe(e,t){const s=new Map;for(const r of ye(e)){if(0===r.children.length)continue;const e=t.get(r.stat)??null;s.set(r.stat,null===e?null:e-r.children.reduce((e,s)=>e+(t.get(s.stat)??0),0))}return s}const je={grid:["import","export"],solar:["production",null],battery:["discharge","charge"],gas:["gas",null],water:["water",null],home:["home","home"]};function Ie(e){return"water"===e.type||"gas"===e.type?e.type:"electricity"}const Re=["stat_rate","stat_rate_inverted","stat_rate_from","stat_rate_to","stat_rate_from_grid","stat_rate_from_solar","stat_rate_to_home","stat_rate_to_grid"];function Ge(e){const t=e.power_config;return[e.stat_rate,...Re.map(e=>t?.[e])].filter(e=>"string"==typeof e)}function Fe(e,t){const s=[];for(const r of e){if(void 0!==t&&Ie(r)!==t)continue;const[e,n]=je[r.type]??["consumption",null],i=Je(r.power_config),o={..."string"==typeof r.stat_rate?{stat_rate:r.stat_rate}:{},...null===i?{}:{power_config:i}};if(r.stat_energy_from&&s.push({type:r.type,role:e,stat:r.stat_energy_from,name:r.name,...o}),null!==n&&r.stat_energy_to&&s.push({type:r.type,role:n,stat:r.stat_energy_to,name:r.name,...o}),"battery"===r.type){const e=r.power_config??{};for(const[t,n]of Be){const i=r[t];if("string"==typeof i&&i){const o=e[t.replace("energy","rate")];s.push({type:r.type,role:n,stat:i,name:r.name,..."string"==typeof o&&o?{stat_rate:o}:{}})}}}}return s}const Be=[["stat_energy_from_grid","from_grid"],["stat_energy_from_solar","from_solar"],["stat_energy_to_home","to_home"],["stat_energy_to_grid","to_grid"]];function Oe(e){return Be.some(([,t])=>t===e)}const Ze=["stat_energy_from","stat_energy_to"],Ue=["grid","solar","battery","gas","water","home"],We=["stat_energy_from","stat_energy_to","stat_rate","power_config"];function Ve(e,t,s){if(void 0===s)return!0;if("home"===e.type)return"home"===s;const[r,n]=je[e.type]??[null,null];return("stat_energy_from"===t?r:n)===s}const Ke=[["stat_rate"],["stat_rate_inverted"],["stat_rate_from","stat_rate_to"]];function Qe(e){if("object"!=typeof e||null===e||Array.isArray(e))return!1;const t=Object.keys(e);return Ke.some(e=>e.length===t.length&&e.every(e=>t.includes(e)))&&Object.values(e).every(e=>"string"==typeof e&&""!==e)}function Je(e){return Qe(e)?{...e}:null}function Ye(e){return"electricity"===e?{}:{kind:e}}function Xe(e,t){if("set_source_rate"===t.type)return void function(e,t){const s=e.find(e=>Ue.includes(e.type)&&Ze.some(s=>e[s]===t.stat&&Ve(e,s,t.role)));if(void 0===s)return;const r=t.power_config??null;if("grid"===s.type||"battery"===s.type){if(t.stat_rate||null!==r&&!Qe(r))return;return delete s.stat_rate,void(null===r?delete s.power_config:s.power_config=structuredClone(r))}if(null!==r)return;const n=t.stat_rate?.trim();n?s.stat_rate=n:delete s.stat_rate}(e,t);if("assign_source"===t.type){if("home"===t.role){const s=e.find(e=>"home"===e.type);s?s.stat_energy_to=t.stat:e.push({type:"home",stat_energy_to:t.stat})}else if("import"===t.role||"export"===t.role){const s="import"===t.role?"stat_energy_from":"stat_energy_to",r=e.filter(e=>"grid"===e.type);let n=t.replace?r.find(e=>e[s]===t.replace):r[0];if(void 0===n){if(t.replace)return;n=structuredClone(he),e.push(n)}n[s]=t.stat}else if("production"===t.role)e.push({type:"solar",stat_energy_from:t.stat,config_entry_solar_forecast:null});else if("battery"===t.role&&t.stat_to)e.push({type:"battery",stat_energy_from:t.stat,stat_energy_to:t.stat_to});else if("water"===t.role||"gas"===t.role){const s=t.role;let r=t.replace?e.find(e=>e.type===s&&e.stat_energy_from===t.replace):void 0;if(void 0===r){if(t.replace)return;r={...structuredClone(pe),type:s},e.push(r)}r.stat_energy_from=t.stat}return}const s=e.map((e,s)=>({index:s,keys:Ue.includes(e.type)?Ze.filter(s=>e[s]===t.stat&&Ve(e,s,t.role)):[]})).filter(e=>e.keys.length>0),r=s.find(t=>"home"!==e[t.index].type)??s[0];if(void 0===r)return;const n=e[r.index];if("grid"===n.type){for(const e of r.keys)n[e]=null;We.every(e=>{return!(t=n[e])||"object"==typeof t&&0===Object.keys(t).length;var t})&&e.splice(r.index,1)}else e.splice(r.index,1)}function et(e,t,s=[]){return be(s,e,t,"electricity").sources}function tt(e,t){return null===e||e<=0||t.some(e=>null!==e&&e<0)?null:t.reduce((e,t)=>e+(t??0),0)/e}const st="home";function rt(e){return e.filter(e=>"solar"===e.type&&"string"==typeof e.stat_energy_from).map(e=>e.stat_energy_from)}function nt(e,t,s){const r=new Set(t.map(e=>e.stat_consumption)),n=new Map;for(const t of rt(e)){const e=s[t];void 0!==e&&r.has(e)&&n.set(e,[...n.get(e)??[],t])}return n}function it(e,t,s){const r=new Set([...nt(e,t,s).values()].flat());return rt(e).filter(e=>!r.has(e)&&s[e]!==st)}const ot="home";function at(e){return e.included_in_stat||ot}const lt={import:1,export:-1,production:1,discharge:1,charge:-1,from_grid:-1,from_solar:-1,to_home:1,to_grid:1};function ut(e){return e.find(e=>"home"===e.type&&"string"==typeof e.stat_energy_to)}function ct(e,t,s){const r=we(e),n=t===ot?r:ye(r).find(e=>e.stat===t)?.children;return void 0===n?null:n.filter(e=>!s.includes(e.stat)).map(e=>e.device)}function dt(e,t,s,{external:r=[],daily:n=[]}={}){const i=e.device_consumption??[],o=e.energy_sources??[],a=e=>({energy:null,power:null,energyReason:e,powerReason:e}),l=ct(i,t,s);if(null===l)return a("no_parent");if(0===l.length)return a("no_children");let u,c;if(t===ot){if(u=function(e){const t=ut(e);if(void 0!==t)return[[t.stat_energy_to,1]];const s=Fe(e).filter(e=>void 0!==lt[e.role]);return s.some(e=>"import"===e.role)?s.map(e=>[e.stat,lt[e.role]]):[]}(o),0===u.length)return a("no_home");c=ut(o)?.stat_rate}else u=[[t,1]],c=i.find(e=>e.stat_consumption===t)?.stat_rate;if(u.push(...l.map(e=>[e.stat_consumption,-1])),u.some(([e])=>r.includes(e)))return a("external");const d=u.map(([e])=>e).filter(e=>n.includes(e));if(d.length>0)return{...a("daily"),daily:d};const _=[],h=[[c,1],...l.map(e=>[e.stat_rate,-1])];for(const[e,t]of h){if("string"!=typeof e||!e)return{energy:u,power:null,energyReason:null,powerReason:"no_power"};_.push([e,t])}return{energy:u,power:_,energyReason:null,powerReason:null}}function _t(e,t){const s=e.device_consumption??[],r=[],n=new Set;for(const e of s){const i=e.stat_consumption;t.includes(i)&&!n.has(i)&&(n.add(i),ct(s,at(e),t)?.length||r.push(i))}return r}function ht(e,t){const s=new Map;for(const t of e.device_consumption??[])s.has(t.stat_consumption)||s.set(t.stat_consumption,at(t));const r=new Map;for(const e of t){const t=s.get(e);void 0===t||r.has(t)||r.set(t,e)}return r}const pt="Roboto, Noto, system-ui, sans-serif";function mt(e){return e.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;")}const gt="#039be5";function ft(e){const t=e.dashed?` stroke-dasharray="${2*e.width} ${1.5*e.width}"`:"";return`<path d="${mt(e.d)}" fill="none" stroke="${e.color}" stroke-width="${e.width}"${t}/>`+(e.head?`<polygon points="${mt(e.head)}" fill="${e.color}"/>`:"")}function vt(e,t){return{width:Math.max(e.width,Math.ceil(48+7*t.length)),height:e.height+40}}function bt(e,t,s,r){const{width:n,height:i}=vt(e,r.footer);return[`<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${i}" viewBox="0 0 ${n} ${i}">`,`<rect width="100%" height="100%" fill="${r.theme.background}"/>`,...e.frames.map(e=>function(e,t){const s=t.theme.group??t.theme.secondary;return`<rect class="frame" x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" rx="14" fill="${s}" fill-opacity="0.05" stroke="${s}" stroke-width="1.5" stroke-dasharray="6 4"/>`}(e,r)),...s.map(ft),...t.map((e,t)=>function(e,t,s){const{x:r,y:n,w:i,h:o}=e.block,{theme:a}=s,l=(e.sub??"").split("\n").filter(Boolean);e.area&&(l[0]=l.length?`${l[0]} · ${e.area}`:e.area);const u=n+o/2+5-10*l.length,c="untracked"===e.block.kind||"placeholder"===e.block.kind||"group"===e.block.kind;return[`<clipPath id="c${t}"><rect x="${r+10}" y="${n}" width="${i-20}" height="${o}"/></clipPath>`,`<rect x="${r}" y="${n}" width="${i}" height="${o}" rx="10" fill="${a.card}" stroke="${e.warn?"#ffa600":a.divider}" stroke-width="${e.warn?2:1}"${c?' stroke-dasharray="6 4"':""}/>`,`<rect x="${r}" y="${n+8}" width="4" height="${o-16}" rx="2" fill="${e.color}"/>`,`<g clip-path="url(#c${t})">`,`<text x="${r+14}" y="${u}" font-family="${pt}" font-size="14" font-weight="500" fill="${a.text}">${mt(e.title)}</text>`,...l.map((e,t)=>`<text x="${r+14}" y="${u+19+15*t}" font-family="${pt}" font-size="12" fill="${a.secondary}">${mt(e)}</text>`),"</g>",e.mark?`<path d="${mt(e.mark)}" transform="translate(${r+i-22-(e.warn?20:0)-(e.info?20:0)} ${n+7}) scale(0.5833)" fill="none" stroke="${a.secondary}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`:"",e.hidden?`<text x="${r+i-10}" y="${n+o-8}" text-anchor="end" font-family="${pt}" font-size="11" fill="${a.secondary}">▸ +${e.hidden}</text>`:"",e.warn?`<circle cx="${r+i-14}" cy="${n+14}" r="8" fill="#ffa600"/><text x="${r+i-14}" y="${n+18}" text-anchor="middle" font-family="${pt}" font-size="12" font-weight="700" fill="#ffffff">!</text>`:"",e.info?(d=r+i-(e.warn?34:14),_=n+14,`<circle class="info" cx="${d}" cy="${_}" r="8" fill="none" stroke="${gt}" stroke-width="1.5"/><text x="${d}" y="${_+4}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="12" font-style="italic" font-weight="700" fill="${gt}">i</text>`):""].join("");var d,_}(e,t,r)),`<text x="24" y="${e.height+20+4}" font-family="${pt}" font-size="12" fill="${r.theme.secondary}">${mt(r.footer)}</text>`,"</svg>"].join("")}function wt(e,t){const s=e.filter(e=>e.block.kind===t).sort((e,t)=>e.block.y-t.block.y||e.block.x-t.block.x);return new Map(s.map((e,t)=>[e,t+1]))}async function yt(e,t,s,r=2){const n=function(e,t,s=2){const r=Math.max(e,1),n=Math.max(t,1);return Math.min(s,16384/r,16384/n,.999*Math.sqrt(16777216/(r*n)))}(t,s,r),i=URL.createObjectURL(new Blob([e],{type:"image/svg+xml"}));try{const e=new Image;await new Promise((t,s)=>{e.onload=()=>t(),e.onerror=()=>s(new Error("The diagram could not be drawn")),e.src=i});const r=document.createElement("canvas");r.width=Math.round(t*n),r.height=Math.round(s*n);const o=r.getContext("2d");if(!o)throw new Error("The diagram could not be drawn");return o.scale(n,n),o.drawImage(e,0,0),await new Promise((e,t)=>r.toBlob(s=>s?e(s):t(new Error("The diagram could not be drawn")),"image/png"))}finally{URL.revokeObjectURL(i)}}const kt="group:";function $t(e){return`${kt}${e}`}function xt(){const e=crypto.getRandomValues(new Uint8Array(16));return e[6]=15&e[6]|64,e[8]=63&e[8]|128,Array.from(e,e=>e.toString(16).padStart(2,"0")).join("")}const St=new Set(["create_group","rename_group","set_group","dissolve_group","move_group"]);class zt extends Error{}function Et(e){const t=new Map;for(const s of e)t.has(s.stat_consumption)||t.set(s.stat_consumption,s.included_in_stat??null);return t}function At(e,t){const s=[],r=new Set,n=t=>{if(!r.has(t)){r.add(t);for(const r of e)r.id===t&&s.push(...r.members);for(const s of e)s.group===t&&n(s.id)}};return n(t),s}function Ct(e,t){const s=new Map(e.map(e=>[e.id,e])),r=new Set;let n=t.group;for(;null!==n&&s.has(n)&&!r.has(n);){if(n===t.id)return!0;r.add(n),n=s.get(n).group}return!1}const Mt=/ \([0-9]+\)$/;function qt(e,t){let s=2;for(;t.has(`${e} (${s})`);)s++;return`${e} (${s})`}function Lt(e,t,s=new Set){const r=Et(t),n=new Set(s),i=function(e){const t=new Set,s=[];for(const r of e)r.name=r.name.trim(),!t.has(r.id)&&r.name&&(t.add(r.id),s.push(r));return s}(structuredClone(e)),o=new Set;for(const e of i)e.members=e.members.filter(e=>!(!r.has(e)||o.has(e))&&(o.add(e),!0));for(const e of i){const t=new Set(At(i,e.id).map(e=>r.get(e)??null));t.has(e.parent)||1!==t.size||(e.parent=[...t][0],n.add(e.id))}for(const e of i)e.members=e.members.filter(t=>(r.get(t)??null)===e.parent);const a=new Map(i.map(e=>[e.id,e]));for(const e of i){if(null===e.group)continue;const t=a.get(e.group);(void 0===t||t.parent!==e.parent||Ct(i,e))&&(e.group=null)}const l=i.filter(e=>At(i,e.id).length>0);return function(e,t){const s=new Set;for(const r of e){if(!t.has(r.id))continue;const n=new Set(e.filter(e=>e.parent===r.parent&&e.id!==r.id&&(!t.has(e.id)||s.has(e.id))).map(e=>e.name));s.add(r.id),n.has(r.name)&&(r.name=qt(r.name.replace(Mt,""),n))}}(l,n),function(e){e.forEach((t,s)=>{if(!e.slice(0,s).some(e=>e.parent===t.parent&&e.name===t.name))return;const r=new Set(e.filter(e=>e.parent===t.parent&&e.id!==t.id).map(e=>e.name));t.name=qt(t.name.replace(Mt,""),r)})}(l),l}function Dt(e,t){const s=e.find(e=>e.id===t);if(void 0===s)throw new zt("unknown_group");return s}function Tt(e,t){const s=new Set([t]);let r=!0;for(;r;){r=!1;for(const t of e)null!==t.group&&s.has(t.group)&&!s.has(t.id)&&(s.add(t.id),r=!0)}return s}function Ht(e,t,s,r){const n=t.trim();if(!n)throw new zt("group_name_empty");if(e.some(e=>e.name.trim()===n&&e.parent===s&&e.id!==r))throw new zt("group_name_taken");return n}function Nt(e,t){for(const s of e)s.members=s.members.filter(e=>e!==t)}function Pt(e,t,s,r){const n=Dt(t,r.id),i=r.parent??null,o=At(t,n.id);if(null!==i){if(function(e,t){const s=Et(e),r=new Set(t);let n=!0;for(;n;){n=!1;for(const[e,t]of s)null!==t&&r.has(t)&&!r.has(e)&&(r.add(e),n=!0)}return r}(e,o).has(i))throw new zt("group_loop");if(!e.some(e=>e.stat_consumption===i))throw new zt("unknown_device")}const a=r.group??null,l=Tt(t,n.id);for(const e of t)l.has(e.id)&&Ht(t,e.name,i,e.id);if(null!==a){const e=Dt(t,a);if(l.has(a))throw new zt("group_loop");if(e.parent!==i)throw new zt("group_parents_differ")}const u=function(e,t,s="electricity",r=[]){return be(e,r,t,s).devices}(e,o.map(e=>({type:"move",stat:e,parent:i,kind:s})),s);for(const e of t)l.has(e.id)&&(e.parent=i);return n.group=a,u}function jt(e,t,s,r){const n=Et(e);if("create_group"===r.type)!function(e,t,s){const r=s.parent??null;if(e.some(e=>e.id===s.id))throw new zt("group_exists");const n=Ht(e,s.name??"",r,null),i=[...s.members];for(const e of i)if(!t.has(e)||t.get(e)!==r)throw new zt("unknown_device_or_parents_differ");const o=(s.groups??[]).map(t=>Dt(e,t));for(const e of o)if(e.parent!==r)throw new zt("group_parents_differ");const a=s.group??null;if(null!==a){if(Dt(e,a).parent!==r)throw new zt("group_parents_differ");if(o.some(t=>Tt(e,t.id).has(a)))throw new zt("group_loop")}for(const t of i)Nt(e,t);for(const e of o)e.group=s.id;e.push({id:s.id,name:n,parent:r,group:a,members:i})}(t,n,r);else if("rename_group"===r.type){const e=Dt(t,r.id);e.name=Ht(t,r.name??"",e.parent,e.id)}else if("set_group"===r.type)!function(e,t,s){const r=s.stat??null,n=s.group_id??null;if(null===r==(null===n))throw new zt("unknown_change");const i=s.group??null,o=null!==i?Dt(e,i):null;if(null!==r){if(!t.has(r))throw new zt("unknown_device");if(null!==o&&o.parent!==t.get(r))throw new zt("group_parents_differ");return Nt(e,r),void o?.members.push(r)}const a=Dt(e,n);if(null!==o){if(o.parent!==a.parent)throw new zt("group_parents_differ");if(Tt(e,a.id).has(o.id))throw new zt("group_loop")}a.group=i}(t,n,r);else if("dissolve_group"===r.type)!function(e,t){const s=Dt(e,t),r=s.group;null!==r&&Dt(e,r).members.push(...s.members);for(const s of e)s.group===t&&(s.group=r);e.splice(e.indexOf(s),1)}(t,r.id);else if("move_group"===r.type)return Pt(e,t,s,r);return e}function It(e,t,s){const r=new Set,n=e.find(e=>e.stat_consumption===s);if(void 0===n)return r;for(const e of t)e.parent===s&&(e.parent=n.included_in_stat??null,r.add(e.id));return r}function Rt(e,t,s){const r=s?.trim()||null;for(const s of e)if(s.members.includes(t)&&s.parent!==r)return void Nt(e,t)}function Gt(e,t,s,r,n=[]){let i=structuredClone(e),o=structuredClone(t),a=structuredClone(n);for(const e of s){if(fe(e)){a=et(a,[e]);continue}if(ve(e)!==r)continue;if("use_as_home_meter"===e.type&&a.some(e=>"home"===e.type))continue;let t=new Set;if(St.has(e.type)){const t=structuredClone(o);try{i=jt(i,t,r,e)}catch(e){if(e instanceof zt)continue;throw e}o=t}else"remove"===e.type||"use_as_home_meter"===e.type?t=It(i,o,e.stat):"move"===e.type&&i.some(t=>t.stat_consumption===e.stat)&&Rt(o,e.stat,e.parent),({devices:i,sources:a}=be(i,a,[e],r));o=Lt(o,i,t)}return{devices:i,groups:o}}function Ft(e,t,s){const r=new Map(e.map((e,t)=>[e.stat,t])),n=s.filter(e=>e.parent===t),i=new Set(n.map(e=>e.id)),o=new Set,a=new Set,l=e=>({node:{type:"device",node:e,children:Ft(e.children,e.stat,s)},order:r.get(e.stat)}),u=t=>{if(a.has(t.id))return null;a.add(t.id);const s=[];for(const n of t.members){const t=r.get(n);void 0===t||o.has(n)||(o.add(n),s.push(l(e[t])))}for(const e of n.filter(e=>e.group===t.id)){const t=u(e);null!==t&&s.push(t)}return a.delete(t.id),0===s.length?null:(s.sort((e,t)=>e.order-t.order),{node:{type:"group",group:t,children:s.map(e=>e.node)},order:s[0].order})},c=[];for(const e of n)if(null===e.group||!i.has(e.group)){const t=u(e);null!==t&&c.push(t)}for(const t of e)o.has(t.stat)||c.push(l(t));return c.sort((e,t)=>e.order-t.order),c.map(e=>e.node)}function Bt(e,t){return Ft(e,null,t)}function Ot(e,t){if("device"===e.type)return t.get(e.node.stat)??null;const s=e.children.map(e=>Ot(e,t)).filter(e=>null!==e);return 0===s.length?null:s.reduce((e,t)=>e+t,0)}function Zt(e,t,s){if(0===s.length)return!1;const r=Et(e),n=new Set;for(const e of s)if(e.startsWith(kt)){const s=t.find(t=>t.id===e.slice(6));if(void 0===s)return!1;n.add(s.parent)}else{if(!r.has(e))return!1;n.add(r.get(e))}return 1===n.size}const Ut={menu:"M3,6H21V8H3V6M3,11H21V13H3V11M3,16H21V18H3V16Z",dots:"M12,16A2,2 0 0,1 14,18A2,2 0 0,1 12,20A2,2 0 0,1 10,18A2,2 0 0,1 12,16M12,10A2,2 0 0,1 14,12A2,2 0 0,1 12,14A2,2 0 0,1 10,12A2,2 0 0,1 12,10M12,4A2,2 0 0,1 14,6A2,2 0 0,1 12,8A2,2 0 0,1 10,6A2,2 0 0,1 12,4Z",refresh:"M17.65,6.35C16.2,4.9 14.21,4 12,4A8,8 0 0,0 4,12A8,8 0 0,0 12,20C15.73,20 18.84,17.45 19.73,14H17.65C16.83,16.33 14.61,18 12,18A6,6 0 0,1 6,12A6,6 0 0,1 12,6C13.66,6 15.14,6.69 16.22,7.78L13,11H20V4L17.65,6.35Z",home:"M10,20V14H14V20H19V12H22L12,3L2,12H5V20H10Z",sun:"M3.55,18.54L4.96,19.95L6.76,18.16L5.34,16.74M11,22.45C11.32,22.45 13,22.45 13,22.45V19.5H11M12,5.5A6,6 0 0,0 6,11.5A6,6 0 0,0 12,17.5A6,6 0 0,0 18,11.5C18,8.18 15.31,5.5 12,5.5M20,12.5H23V10.5H20M17.24,18.16L19.04,19.95L20.45,18.54L18.66,16.74M20.45,4.46L19.04,3.05L17.24,4.84L18.66,6.26M13,0.55H11V3.5H13M4,10.5H1V12.5H4M6.76,4.84L4.96,3.05L3.55,4.46L5.34,6.26L6.76,4.84Z",chevronLeft:"M15.41,16.58L10.83,12L15.41,7.41L14,6L8,12L14,18L15.41,16.58Z",chevronRight:"M8.59,16.58L13.17,12L8.59,7.41L10,6L16,12L10,18L8.59,16.58Z",lightbulb:"M12,2A7,7 0 0,1 19,9C19,11.38 17.81,13.47 16,14.74V17A1,1 0 0,1 15,18H9A1,1 0 0,1 8,17V14.74C6.19,13.47 5,11.38 5,9A7,7 0 0,1 12,2M9,21V20H15V21A1,1 0 0,1 14,22H10A1,1 0 0,1 9,21M12,4A5,5 0 0,0 7,9C7,11.05 8.23,12.81 10,13.58V16H14V13.58C15.77,12.81 17,11.05 17,9A5,5 0 0,0 12,4Z",flash:"M7,2V13H10V22L17,10H13L17,2H7Z",fire:"M17.66,11.2C17.43,10.9 17.15,10.64 16.89,10.38C16.22,9.78 15.46,9.35 14.82,8.72C13.33,7.26 13,4.85 13.95,3C13,3.23 12.17,3.75 11.46,4.32C8.87,6.4 7.85,10.07 9.07,13.22C9.11,13.32 9.15,13.42 9.15,13.55C9.15,13.77 9,13.97 8.8,14.05C8.57,14.15 8.33,14.09 8.14,13.93C8.08,13.88 8.04,13.83 8,13.76C6.87,12.33 6.69,10.28 7.45,8.64C5.78,10 4.87,12.3 5,14.47C5.06,14.97 5.12,15.47 5.29,15.97C5.43,16.57 5.7,17.17 6,17.7C7.08,19.43 8.95,20.67 10.96,20.92C13.1,21.19 15.39,20.8 17.03,19.32C18.86,17.66 19.5,15 18.56,12.72L18.43,12.46C18.22,12 17.66,11.2 17.66,11.2M14.5,17.5C14.22,17.74 13.76,18 13.4,18.1C12.28,18.5 11.16,17.94 10.5,17.28C11.69,17 12.4,16.12 12.61,15.23C12.78,14.43 12.46,13.77 12.33,13C12.21,12.26 12.23,11.63 12.5,10.94C12.69,11.32 12.89,11.7 13.13,12C13.9,13 15.11,13.44 15.37,14.8C15.41,14.94 15.43,15.08 15.43,15.23C15.46,16.05 15.1,16.95 14.5,17.5H14.5Z",alert:"M11,15H13V17H11V15M11,7H13V13H11V7M12,2C6.47,2 2,6.5 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M12,20A8,8 0 0,1 4,12A8,8 0 0,1 12,4A8,8 0 0,1 20,12A8,8 0 0,1 12,20Z",water:"M12,20A6,6 0 0,1 6,14C6,10 12,3.25 12,3.25C12,3.25 18,10 18,14A6,6 0 0,1 12,20Z",undo:"M12.5,8C9.85,8 7.45,9 5.6,10.6L2,7V16H11L7.38,12.38C8.77,11.22 10.54,10.5 12.5,10.5C16.04,10.5 19.05,12.81 20.1,16L22.47,15.22C21.08,11.03 17.15,8 12.5,8Z",history:"M13.5,8H12V13L16.28,15.54L17,14.33L13.5,12.25V8M13,3A9,9 0 0,0 4,12H1L4.96,16.03L9,12H6A7,7 0 0,1 13,5A7,7 0 0,1 20,12A7,7 0 0,1 13,19C11.07,19 9.32,18.21 8.06,16.94L6.64,18.36C8.27,20 10.5,21 13,21A9,9 0 0,0 22,12A9,9 0 0,0 13,3"},Wt={integral:"M16 3.5c-2.4-1-4.5 0-4.5 3.2v10.6c0 3.2-2.1 4.2-4.5 3.2",group:"M17 4.5H7l6 7.5-6 7.5h10",template:"M9 4C7 4 6.5 5 6.5 7v2.5C6.5 11 5.5 12 4 12c1.5 0 2.5 1 2.5 2.5V17c0 2 .5 3 2.5 3M15 4c2 0 2.5 1 2.5 3v2.5c0 1.5 1 2.5 2.5 2.5-1.5 0-2.5 1-2.5 2.5V17c0 2-.5 3-2.5 3",utility_meter:"M4 7h16v10H4zM10 7v10M14 7v10",helper:"M15.5 4c-2 0-3 1-3.5 3l-2.5 10c-.5 2-1.5 3-3.5 3M8.5 10.5h7",external:"M7 18.5a4 4 0 0 1-.6-7.96 5.5 5.5 0 0 1 10.6-1.3A4.6 4.6 0 0 1 17.4 18.5Z"};function Vt(e){return O`<svg class="mdi" viewBox="0 0 24 24" aria-hidden="true"><path d=${Ut[e]}></path></svg>`}const Kt="0.14.1",Qt=`https://github.com/Skylolerr/ha-energy-flow-mapper/releases/tag/v${Kt}`,Jt="energy_flow_mapper.news";const Yt={no_parent:"rest_reason_no_parent",no_children:"rest_reason_no_children",no_home:"rest_reason_no_home",external:"rest_reason_external",daily:"rest_reason_daily",exists:"rest_reason_exists"};function Xt(e,t){if(void 0===e)return[];const s=Object.keys(e).filter(e=>"removed_outside"!==e&&"unsaved"!==e),r=Array.isArray(e.removed_outside)?e.removed_outside:[],n=new Set(t.map(e=>e.stat_consumption));return[...s,...r.filter(e=>n.has(e)&&!s.includes(e))]}const es=/^(?!.+__)(?!_)[\da-z_]+(?<!_)\.(?!_)[\da-z_]+(?<!_)$/;function ts(e,t,s){return(dt(e,t,s).energy??[]).map(([e])=>e)}function ss(e,t,s,r,n){const i=dt(e,t,s);if(null===i.energy)return i;const o=i.energy.map(([e])=>e).filter(e=>!function(e,t){return es.test(e)&&"external"!==t(e)?.stat_type}(e,r)),a=dt(e,t,s,{external:o,daily:n??i.energy.filter(([e])=>!0===r(e)?.daily_reset).map(([e])=>e)});return null===a.power||a.power.every(([e])=>es.test(e))?a:{...a,power:null,powerReason:"no_power"}}function rs(e,t,s,r,n){return ht(e,s).has(t)?"exists":ss(e,t,s,r,n).energyReason}function ns(e,t,s){const r=s.filter(t=>("add"===t.type||"move"===t.type)&&t.stat===e&&"electricity"===(t.kind??"electricity")),n=r.filter(e=>"move"===e.type).at(-1);if(void 0!==n)return n.parent??null;const i=t.find(t=>t.stat_consumption===e);return void 0!==i?i.included_in_stat??null:r.filter(e=>"add"===e.type).at(-1)?.parent??null}function is(e,t,s){const r=(e.device_consumption??[]).find(e=>e.stat_consumption===t);return!!r?.stat_rate&&null===dt(e,at(r),s).power&&!_t(e,s).includes(t)}const os=220,as=72,ls=160,us=ot,cs={import:"var(--energy-grid-consumption-color, #488fc2)",export:"var(--energy-grid-return-color, #8353d1)",production:"var(--energy-solar-color, #ff9800)",battery:"var(--energy-battery-out-color, #4db6ac)",discharge:"var(--energy-battery-out-color, #4db6ac)",charge:"var(--energy-battery-in-color, #f06292)",gas:"var(--energy-gas-color, #8e021b)",water:"var(--energy-water-color, #00bcd4)",consumption:"var(--energy-gas-color, #8e021b)",home:"var(--secondary-text-color)"},ds=["import","production","battery","export"],_s=["water"],hs=["gas"],ps=[...ds,"home"],ms=["import","production","discharge","gas","water","consumption","home","to_home","to_grid"];function gs(e){return`untracked:${e}`}function fs(e,t,s,r,n){return e.map(e=>{if("group"===e.type){const i=$t(e.group.id),o=t.has(i)?[]:fs(e.children,t,s,r,n);return{id:i,kind:"group",group:e.group,display:e,children:o}}const i=e.node.stat,o=(r.get(i)??[]).map(e=>{return{id:(t=e.stat,s=i,`solar:${t}@${s}`),kind:"solar",stat:e.stat,source:e,placedAt:i,children:[]};var t,s}),a=0===e.children.length||t.has(i)?o:[...o,...fs(e.children,t,s,r,n),...s&&!n.has(i)?[{id:gs(i),kind:"untracked",stat:i,children:[]}]:[]];return{id:i,kind:"device",stat:i,node:e.node,display:e,children:a}})}function vs(e){return e.map(e=>({type:"device",node:e,children:vs(e.children)}))}function bs(e){return"group"===e.kind&&e.children.length>0}function ws(e,t,s){if(0===e.children.length)return t;const r=e.children.reduce((e,r)=>e+ws(r,t,s),0);return Math.max(t,r+s*(e.children.length-1))+(bs(e)?24:0)}function ys(e,t,s,r,n=new Set,i=ds,o=!0,a="horizontal",l=!1,u=new Map,c=new Set){const d=[],_=[],h=[],p="vertical"===a,m=p?os:as,g=p?as:os,f=p?ls:as,v=p?as:ls,b=p?80:56,w=p?12:24,y=(e,t)=>p?{x:e,y:t}:{x:t,y:e},k=new Set(t.map(e=>"battery"===e.type?"battery":e.role)),$=t.map((e,t)=>({id:`source:${t}`,kind:"source",x:0,y:0,w:ls,h:as,stat:e.stat,role:e.role,source:e}));for(const e of i)k.has(e)||$.push({id:`placeholder:${e}`,kind:"placeholder",x:0,y:0,w:ls,h:as,role:e});const x=$.length*v+($.length-1)*w,S=fs(e.length>0&&"type"in e[0]?e:vs(e),n,o,u,c);o&&l&&!c.has(us)&&S.push({id:gs(us),kind:"untracked",stat:us,children:[]});const z=S.length?S.reduce((e,t)=>e+ws(t,g,w),0)+w*(S.length-1):g,E=Math.max(x,z,g),A=24+E/2;let C=A-x/2;for(const e of $)Object.assign(e,y(24,C)),C+=v+w,d.push(e);const M=24+f+b;d.push({id:us,kind:"home",...y(M,A-g/2),w:os,h:as});for(const e of $){if("source"!==e.kind)continue;const t=ms.includes(e.role);_.push({from:t?e.id:us,to:t?us:e.id,kind:"source",power:null})}let q=M+m;const L=(e,t,n,i)=>{const o=ws(e,g,w),a=M+(n+1)*(m+b),l=a+m;q=Math.max(q,l);const u=e.stat??"";let c;c="untracked"===e.kind?r.get(u)??null:"group"===e.kind?Ot(e.display,s):"solar"===e.kind?null:s.get(u)??null,d.push({id:e.id,kind:e.kind,...y(a,t+(o-g)/2),w:os,h:as,stat:e.stat,node:e.node,group:e.group,..."solar"===e.kind?{role:"production",source:e.source,placedAt:e.placedAt}:{}}),_.push("solar"===e.kind?{from:e.id,to:i,kind:"solar",power:c}:{from:i,to:e.id,kind:e.kind,power:c});const f=bs(e)?{id:e.id,...y(a-12,t),...p?{w:0,h:o}:{w:o,h:0},group:e.group}:null;f&&h.push(f);let v=t+(o-(e.children.reduce((e,t)=>e+ws(t,g,w),0)+w*(e.children.length-1)))/2,k=l;for(const t of e.children)k=Math.max(k,L(t,v,n+1,e.id)),v+=ws(t,g,w)+w;if(f){k+=12,q=Math.max(q,k);const e=k-(a-12);p?f.w=e:f.h=e}return k};let D=A-z/2;for(const e of S)L(e,D,0,us),D+=ws(e,g,w)+w;const T=E+48,H=q+24;return{blocks:d,edges:_,frames:h,width:p?H:T,height:p?T:H}}function ks(e,t){return null===e||t<=0?2:2+6*Math.min(1,Math.max(0,e)/t)}function $s(e,t,s=0,r="horizontal"){if("vertical"===r){const r=e.x<=t.x,n=r?e.x+e.w:e.x,i=e.y+e.h/2,o=r?t.x-s:t.x+t.w+s,a=t.y+t.h/2,l=(n+o)/2;return`M ${n} ${i} C ${l} ${i}, ${l} ${a}, ${o} ${a}`}const n=e.y<=t.y,i=e.x+e.w/2,o=n?e.y+e.h:e.y,a=t.x+t.w/2,l=n?t.y-s:t.y+t.h+s,u=(o+l)/2;return`M ${i} ${o} C ${i} ${u}, ${a} ${u}, ${a} ${l}`}function xs(e){const t=Math.max(5,.9*e+2.5);return{half:t,length:1.3*t}}function Ss(e,t,s=6,r=1.4*s,n="horizontal"){if("vertical"===n){const n=e.x<=t.x,i=n?t.x:t.x+t.w,o=t.y+t.h/2,a=n?i-r:i+r;return`${a},${o-s} ${a},${o+s} ${i},${o}`}const i=e.y<=t.y,o=t.x+t.w/2,a=i?t.y:t.y+t.h,l=i?a-r:a+r;return`${o-s},${l} ${o+s},${l} ${o},${a}`}const zs={title:"Energy Flow Mapper",menu:"Menu",more:"More",reload:"Reload",undo:"Undo last save",backups:"Backups",loading:"Loading…",load_failed:"The energy settings could not be loaded.",sources_hint:"Drag a free sensor onto a source, or tap a source. Change prices in the energy settings.",open_energy_settings:"Energy settings",role_import:"Grid import",role_export:"Grid export",role_production:"Solar production",role_discharge:"Battery discharge",role_charge:"Battery charge",role_from_grid:"Battery charge from grid",role_from_solar:"Battery charge from solar",role_to_home:"Battery discharge to home",role_to_grid:"Battery discharge to grid",role_gas:"Gas",role_water:"Water",role_home:"Home meter",diagram:"Energy flow",zoom_hint:"Zoom with the mouse wheel or two fingers, drag an empty area to move.",zoom_in:"Zoom in",zoom_out:"Zoom out",fit:"Fit",orientation_label:"Orientation",orientation_horizontal:"Horizontal",orientation_vertical:"Vertical",role_battery:"Battery",home_measured:"{power} measured",home_stale:"{name}: data not recent enough",home_calculated:"{power} calculated",period_label:"Period",period_now:"Now",period_today:"Today",period_week:"7 days",period_month:"30 days",energy_loading:"Loading consumption …",detail_energy:"Energy in period",devices_hint:"Drag a device onto another one to include it there, or use the ⋮ menu.",home:"Home",untracked:"Untracked consumption",untracked_without_one:"without {name}",untracked_without_many:"without {count} devices",untracked_missing_title:"No value: {names}",free_sensors:"Free sensors",free_collapse:"Hide free sensors",free_expand:"Show free sensors",free_sensors_hint:"Energy meters that are not in the energy dashboard yet.",free_contained:"Contained in meters",free_contained_hint:"These sensors are already part of a meter in your energy settings. Check that before you add one as well.",free_contained_in:"Part of {meter}",search:"Search",no_candidates:"No free energy sensors.",add:"Add",add_title:"Add {name} under …",with_power:"Power sensor: {entity}",actions:"Actions for {name}",move:"Move to …",move_title:"Move {name} to …",top_level:"Top level (Home)",no_targets:"There is no other place for this device.",rename:"Rename …",rename_title:"Rename {name}",replace_with:"Replace with …",replace_title:"Replace {name} with …",replace_hint:"Takes over place, child devices, group and the name you set.",replace_none:"No free sensors",name_label:"Name",name_hint:"Leave empty to use the entity name.",remove:"Remove from the energy dashboard",use_as_home_meter:"Use as home meter",remove_hint:"Its child devices move up one level.",cancel:"Cancel",ok:"OK",close:"Close",news_title:"New in {version}:",news_text:"Untracked consumption keeps counting when a device drops out.",news_details:"Details",details:"Details",select_hint:"Select a device to see its details.",detail_statistic:"Statistic",detail_power_sensor:"Power sensor",detail_device:"Device",detail_area:"Area",detail_power:"Power now",detail_untracked:"Untracked by its child devices",detail_issues:"Problems",none:"–",change_one:"1 change",change_other:"{count} changes",discard:"Discard",save:"Save",confirm_title:"Save changes?",confirm_errors:"Fix these problems first:",confirm_kept:"These problems were already in your energy settings. They stay as they are and don't prevent saving:",confirm_kept_rejected:"These problems were already in your energy settings:",confirm_warnings:"Please note:",checking:"Checking …",saving:"Saving …",saved:"Saved. A backup of the previous settings was created.",nothing_to_save:"Nothing changed.",diff_added:"{name} added",diff_added_under:"{name} added under {to}",diff_removed:"{name} removed",diff_moved:"{name} moved under {to}",diff_moved_top:"{name} moved to the top level",diff_renamed:"{name} renamed to “{to}”",diff_renamed_reset:"{name} uses the entity name again",diff_rate:"Power sensor of {name} changed",issue_cycle:"Part of a loop of devices",issue_self_parent:"Included in itself",issue_duplicate:"Listed more than once",issue_missing_parent:"Its upstream device is not in the energy dashboard",issue_source_and_device:"Also used as a source",issue_statistic_missing:"Statistic not found",issue_not_energy_unit:"Unit {unit} is not an energy unit",issue_children_exceed_parent:"Its child devices use more than this device",issue_devices_exceed_home:"The devices use more than the home",issue_counted_twice:"Also counted in the meter of another device, but not placed below it",issue_counted_twice_in:"Already counted in {meter}, but not placed below it",ha_reports:"Home Assistant reports",coverage_toggle:"Coverage",types_toggle:"Mark helpers",type_sensor:"Sensor",type_helper:"Helper",type_helper_kind:"Helper: {kind}",type_integral:"integral",type_group:"group",type_template:"template",type_utility_meter:"utility meter",type_external:"External statistic",detail_type:"Type",coverage_percent:"{percent}% covered by devices",coverage_over:"over 100% covered by devices",coverage_below_one:"< 1% covered by devices",suggestion_text:"Suggestion: included in {parent}",suggestion_apply:"Apply",suggestion_ignore:"Ignore",suggestion_apply_all:"Apply all suggestions",suggestion_show_ignored:"Show ignored suggestions again",export_image:"Save as image",export_title:"Save diagram as image",export_hide_names:"Hide names",export_hide_hint:"Devices become Device 1, 2, …; areas and sensor names are left out.",export_save:"Save",export_device:"Device {n}",export_footer:"Energy Flow Mapper · {tab} · {period} · {time}",export_draft:"Draft, not saved",export_failed:"The image could not be created.",backups_title:"Backups",backups_empty:"No backups yet. One is created before every save.",backup_by:"by {user}",restore:"Restore",restore_confirm:"Restore the backup from {date}? The current settings are backed up first.",undo_confirm:"Restore the settings from before the last save ({date})? The current settings are backed up first.",draft_lost:"Your unsaved changes will be discarded.",restored:"Backup restored.",summary_added:"{count} added",summary_removed:"{count} removed",summary_moved:"{count} moved",summary_renamed:"{count} renamed",summary_rate:"{count} with new power or flow sensor",summary_restored:"Restored a backup",error_conflict:"The energy settings or groups were changed elsewhere in the meantime. They were reloaded; check your changes and save again.",error_not_loaded:"Energy Flow Mapper is not loaded.",error_unsupported_energy_api:"The energy settings of this Home Assistant release are not supported. The editor is disabled to protect your settings.",assign_title:"Assign {role}",assign_hint:"Pick a free energy meter.",battery_title:"Battery: charging meter",battery_hint:"{name} measures discharging. Pick the meter that measures charging.",source_assign:"Assign sensor …",source_replace:"Replace sensor …",source_remove:"Remove as source",power_only:"Power only",power_only_hint:"These power sensors have no energy meter. “Create meter” adds an integral helper right away; it stays even without Energy Flow Mapper.",create_meter:"Create meter",create_meter_title:"Create an energy meter for {name}?",create_meter_text:"The helper “{helper}” is created right away under Settings → Helpers. It is an ordinary Home Assistant helper and stays even if you remove Energy Flow Mapper. Its meter is then added to your draft.",creating:"Creating …",meter_created:"Meter “{name}” created and added to the draft.",energy_suffix:"Energy",external_statistic:"External statistic",created_by:"Created by Energy Flow Mapper",detail_helper:"Helper",diff_source_added:"{name} assigned as {role}",diff_source_removed:"{name} removed as {role}",summary_source_added:"{count} assigned as source",summary_source_removed:"{count} removed as source",diff_source_rate:"Power sensor of {name} ({role}) changed",diff_source_rate_flow:"Flow sensor of {name} ({role}) changed",summary_source_rate:"{count} source(s) with new power or flow sensor",issue_duplicate_source:"Used by more than one source",error_unknown_source:"This sensor is not a source in the energy dashboard.",error_invalid_power_config:"This power sensor does not fit this source.",error_home_exists:"There is already a home meter.",error_home_not_supported:"This Home Assistant release has no home meter; it needs 2026.11 or newer.",error_not_a_power_candidate:"This sensor is not a power or flow sensor without a meter.",error_integral_failed:"The helper for the meter could not be created.",confirm_rejected:"Home Assistant does not accept these settings:",source_last_meter:"This is the last meter of this grid connection. Removing it removes the connection with its prices.",error_invalid_changes:"The draft has errors and was not saved.",error_restore_invalid:"This backup cannot be restored: together with the current energy settings it would cause errors ({issues}). Nothing was changed.",error_device_exists:"This device is already in the energy dashboard.",error_unknown_device:"A device of your draft is no longer in the energy dashboard. Discard the draft and try again.",error_unknown_change:"This change is not supported.",error_backup_not_found:"This backup no longer exists.",error_rejected_by_home_assistant:"Home Assistant rejected the settings: {error}",backups_hint:"Kept in the Home Assistant configuration folder, so every Home Assistant backup includes them. Export a file to keep a copy elsewhere.",export_current:"Export current settings",import_file:"Import from file …",export:"Export",import_title:"Import {file}",import:"Import",import_unchanged:"This file holds your current settings. There is nothing to import.",import_invalid_file:"This file could not be read. Pick a file exported by Energy Flow Mapper.",imported:"Imported. The previous settings were backed up.",summary_imported:"Imported a file",error_invalid_import:"This file is not an Energy Flow Mapper export.",error_unknown:"Error: {message}",tabs_label:"Energy dashboard part",tab_electricity:"Electricity",tab_gas:"Gas",diagram_gas:"Gas meters",free_sensors_hint_gas:"Gas meters that are not in the energy dashboard yet.",no_candidates_gas:"No free gas meters.",assign_hint_gas:"Pick a free gas meter.",tab_water:"Water",diagram_water:"Water flow",free_sensors_hint_water:"Water meters that are not in the energy dashboard yet.",no_candidates_water:"No free water meters.",assign_hint_water:"Pick a free water meter.",with_flow:"Flow sensor: {entity}",detail_flow_sensor:"Flow sensor",detail_flow:"Flow now",detail_volume:"Water in period",issue_not_water_unit:"Unit {unit} is not a water unit",diff_water:"Water: {text}",diff_rate_water:"Flow sensor of {name} changed",undo_change:"Undo change",undo_change_hint:"Take back the last change of the draft (Ctrl+Z)",draft_restored:"Your unsaved changes were restored.",draft_outdated:"Your unsaved changes could not be restored because the energy settings were changed meanwhile.",blocked_one:"1 problem prevents saving",blocked_other:"{count} problems prevent saving",blocked_hint:"Click Save to see the problems.",show_block:"Show",change_undone:"Last change taken back.",flow_only:"Flow only",flow_only_hint:"These flow sensors have no water meter. “Create meter” adds an integral helper right away; it stays even without Energy Flow Mapper.",create_water_meter_title:"Create a water meter for {name}?",create_water_meter_text:"The helper “{helper}” is created right away under Settings → Helpers. It adds up the flow to water (L/min to litres, m³/h to m³) and is shown as water. It is an ordinary Home Assistant helper and stays even if you remove Energy Flow Mapper. Its meter is then added to your draft.",water_suffix:"Water",free_sensors_hint_gas_sources:"Gas meters that are not in the energy dashboard yet. Gas devices need Home Assistant 2026.12 or newer; until then there are only gas meters.",diagram_gas_flow:"Gas flow",detail_volume_gas:"Gas in period",issue_not_gas_unit:"Unit {unit} is not a gas unit",diff_gas:"Gas: {text}",flow_only_hint_gas:"These flow sensors have no gas meter. “Create meter” adds an integral helper right away; it stays even without Energy Flow Mapper.",create_gas_meter_title:"Create a gas meter for {name}?",create_gas_meter_text:"The helper “{helper}” is created right away under Settings → Helpers. It adds up the flow to gas (m³/h to m³) and is shown as gas. It is an ordinary Home Assistant helper and stays even if you remove Energy Flow Mapper. Its meter is then added to your draft.",gas_suffix:"Gas",sum_rate_source_gas:"No flow sum: the flow of a gas source cannot be added to a flow sum.",error_gas_devices_not_supported:"This Home Assistant release has no gas devices; they need 2026.12 or newer.",find_device:"Find device",find_none:"No match",find_count:"{index} of {count}",find_next:"Next",card_empty:"No devices in the energy dashboard yet.",card_root_missing:"This device is no longer in the energy dashboard. Pick another one in the card settings.",card_root_group_missing:"This group no longer exists. Pick another start in the card settings.",card_root_all:"Whole home",card_root_group:"Group: {name}",card_root_group_in:"Group: {name} (in {parent})",card_stale:"Could not refresh, showing the last values.",card_field_title:"Title (empty: no title)",card_field_kind:"Show",card_field_root:"Start at",card_field_show_sources:"Show sources",card_field_show_untracked:"Show untracked consumption",card_field_show_coverage:"Show how much the devices cover",card_field_show_types:"Mark helpers and external statistics",card_colors:"Colors",card_source_colors:"Source colors",card_color_devices:"Devices",card_color_groups:"Groups",card_color_background:"Block background",card_color_border:"Block border",card_color_text:"Text",select_mode:"Select",select_done:"Done",select_mode_hint:"Tap blocks to select them for grouping. Ctrl+click works too.",selected_count:"{count} selected",group_selection:"Group",clear_selection:"Clear selection",group_parents_hint:"Only devices with the same parent",group_name_title:"Name the new group",group_devices_one:"1 device",group_devices_other:"{count} devices",group_actions:"Actions for group {name}",diff_group_created:"Group “{name}” created ({devices})",diff_group_renamed:"Group “{from}” renamed to “{to}”",diff_group_dissolved:"Group “{name}” dissolved",diff_group_changed:"Group “{name}” changed ({devices})",summary_group_created:"{count} group(s) created",summary_group_renamed:"{count} group(s) renamed",summary_group_dissolved:"{count} group(s) dissolved",summary_group_changed:"{count} group(s) changed",export_group:"Group {n}",error_unknown_group:"{stat} is not a group.",error_group_parents_differ:"{stat} does not belong below the same device as this group.",error_group_loop:"A group cannot be moved into itself or below one of its own devices ({stat}).",error_group_name_empty:"A group needs a name.",error_group_name_taken:"There is already a group called {stat} here.",error_group_exists:"The group {stat} already exists.",group_dissolve:"Dissolve group",suggest_groups:"Suggest groups from areas",suggest_groups_none:"No groups to suggest: no two ungrouped devices below the same parent share an area.",sum_create:"Create sum meter",sum_create_button:"Create",sum_members:"Sensors in the sum",sum_fixed_hint:"Every device of the group is in the sum; you can add more sensors.",sum_add:"Add sensor",sum_remove:"Remove {name} from the sum",sum_no_sensors:"No other sensor can be added.",sum_blocked:"The marked sensors cannot be summed, so the sum meter cannot be created.",sum_text:"The helper “{helper}” is created right away under Settings → Helpers and adds up these sensors. It is an ordinary Home Assistant helper and stays even if you undo the change or remove Energy Flow Mapper. Its meter is then added to your draft; every device in the sum moves below it, sources stay sources.",sum_text_replace:"The helper “{helper}” is created right away under Settings → Helpers and adds up these sensors. It is an ordinary Home Assistant helper and stays even if you undo the change or remove Energy Flow Mapper. Its meter then takes the place of {name} in your draft, with its children; sources stay sources.",sum_rate_hint:"Every meter of the sum has a power sensor, so a second helper “{helper}” adds up their power.",sum_rate_hint_water:"Every meter of the sum has a flow sensor, so a second helper “{helper}” adds up their flow.",sum_rate_missing:"No power sum, because these have no power sensor: {names}.",sum_rate_missing_water:"No flow sum, because these have no flow sensor: {names}.",sum_rate_source_sign:"No power sum: the power of grid and battery cannot be added up, because its sign depends on the direction.",sum_rate_source_water:"No flow sum: the flow of a water source cannot be added to a flow sum.",sum_replace:"Replace {name}",sum_replace_reason:"It is already part of the sum; below the new meter it would count twice.",sum_created:"Sum meter “{name}” created and added to the draft.",sum_solar_use_setup:"A sum meter with a solar needs the guided setup “Solar feeds in here…”: only it checks how your circuit meter counts, so that nothing is counted twice or wrongly. So this sum is not created.",sum_member_unchecked:"Not checked: too few statistics to tell whether it starts again at 0",sum_periodic_solar:"For a solar in a circuit, “Solar feeds in here…” builds the gross meter instead.",sum_periodic_way:"What to do: use the device's lifetime total sensor instead, or create a meter from its power sensor (an integral helper under Settings → Devices & services → Helpers).",sum_mixed_total:"A meter that counts total (a gross or net meter, which may also fall) cannot be summed with meters that only rise (total_increasing): Home Assistant would not take the sum as a meter. Instead, keep these devices separate in the tree.",sum_state_class_list:"State classes: {list}.",sum_solar_save_first:"{names}: a solar changed in your draft only (added, removed or with another power sensor). Save first, then create the sum.",sum_solar_no_device:"The sum has no device the solar could feed into. Remove the solar from the sum.",sum_solar_is:"A solar or part of one: {names}.",sum_solar_open_setup:"Set up the solar for {name}",sum_solar_one_device:"The setup builds the gross meter of the device the solar feeds into; its gross meter then stays a device of its own. Sum the other devices without the solar.",sum_solar_holders:"Already hold a solar: {names}. If one is a gross meter already (consumption with its own solar), mark it below; otherwise remove it from the sum.",sum_solar_holders_group:"Already hold a solar: {names}. If one is a gross meter already (consumption with its own solar), mark it below; otherwise move it out of the group first: every device of a group is in its sum.",sum_solar_no_device_group:"The sum has no device the solar could feed into. Move the solar out of the group first: every device of a group is in its sum.",sum_solar_one_device_group:"The setup builds the gross meter of the device the solar feeds into; its gross meter then stays a device of its own. Move the solar out of the group first, then sum the group.",sum_solar_group_move:"Move the solar out of the group first: every device of a group is in its sum.",sum_gross_ok:"{name} is already a gross meter (consumption with solar) – sum anyway",sum_periodic:"These meters start again at 0 now and then (daily, for example), so the sum cannot be created: with them it would fall at each of their resets, and Home Assistant would count the whole sum again. Remove them from the sum.",sum_periodic_member:"{name}: {evidence}",sum_check_unknown:"Not checked: whether a meter starts again at 0 every day could not be checked (the recorder did not answer). You can still create the sum.",sum_check_retry:"Check again",sum_checking:"Checking whether a meter starts again at 0 every day …",sum_need_name:"Give the helper a name.",sum_need_member:"Add at least one sensor.",evidence_utility_meter:"a utility meter helper that resets in a cycle",evidence_last_reset:"its start time (last_reset) changes",evidence_drop:"fell on {date} at {time} from {before} to {after}",evidence_statistics:"its statistics show it starting again at 0",sum_reason_external:"External statistic: a helper cannot add it up",sum_reason_not_sensor:"Not a sensor",sum_reason_unavailable:"Not found in Home Assistant",sum_reason_device_class:"Device class is not {device_class}",sum_reason_state_class:"State class is not total or total increasing",power_suffix:"Power",flow_suffix:"Flow",error_sum_not_possible:"{entity} cannot be summed: it needs to be a sensor with the right device class and a total or total-increasing state class.",error_sum_state_classes_differ:"The sensors do not all have the same state class (total or total increasing), so their sum would not be accepted as a meter.",error_sum_failed:"The sum meter could not be created.",error_sum_member_rest:"{entity} is the untracked consumption of a device (a rest device). It cannot be part of a sum: the sum would count itself.",error_sum_with_solar:"{entity} is a solar meter or holds one. A sum meter with a solar needs the guided setup “Solar feeds in here…” instead.",error_template_failed:"The template helper for the meter could not be created.",error_returned_disabled:"The returned energy sensor {entity_id} is disabled. Enable it in its entity settings in Home Assistant first.",error_daily_without_power:"{entity_id} starts again at 0 every day, so only “From power” could build the gross meter, and it needs a power sensor for the circuit and one for the solar.",error_solar_already_in_meter:"{entity_id} already adds up the solar, so a gross meter would count the solar twice. Use it as it is, or remove the solar from the sum first.",error_unsupported_input:"{entity_id} cannot be used in the gross meter: it needs to be a sensor with an energy or power unit.",error_daily_check_failed:"The check whether the meters of {entity_id} start again at 0 every day could not run: the recorder did not answer in time. Try again in a moment.",error_input_not_ready:"{entity_id} has no value right now, so the starting value of the gross meter cannot be set. Try again when it reports one.",discard_title:"Discard the draft?",discard_confirm:"All {count} changes of the draft will be lost. This cannot be undone.",tools:"Tools",help:"Help",sum_name_exists:"An entity named “{name}” already exists. The new helper would get the same name; choose another one to tell them apart.",power_sensor:"Power sensor …",flow_sensor:"Flow sensor …",power_variant_single:"Standard",power_variant_inverted:"Inverted",power_variant_two:"Two sensors",power_none:"None",power_same_device:"Same device",power_sensor_label:"Power sensor",flow_sensor_label:"Flow sensor",power_variant_single_grid:"One sensor: positive while drawing from the grid, negative while returning to it.",power_variant_inverted_grid:"One sensor with the opposite sign: positive while returning to the grid, negative while drawing from it.",power_variant_two_grid:"One sensor for import power and one for export power, each positive.",power_variant_single_battery:"One sensor: positive while discharging, negative while charging.",power_variant_inverted_battery:"One sensor with the opposite sign: positive while charging, negative while discharging.",power_variant_two_battery:"One sensor for discharge power and one for charge power, each positive.",hints:"Hints",hint_returned_energy:"Its device also counts returned energy ({entity}). If a solar feeds into this circuit, this meter only sees what the circuit draws from the house, not what the solar produces in it.",hint_returned_energy_disabled:"Its device also has a returned energy sensor ({entity}), which is disabled, and this circuit fed energy back lately (its power went below 0). If a solar feeds into this circuit, this meter only sees what the circuit draws from the house, not what the solar produces in it.",hint_daily_in_sum:"This sum mixes meters that start again at 0 every day with meters that do not: {names}. The sum then drops once a day, and Home Assistant counts the whole sum again. In the helper, use a meter that does not reset instead (for a solar, an integral of its power).",hint_power_available:"Its device has a power sensor that is not set: {entity}.",hint_flow_available:"Its device has a flow sensor that is not set: {entity}.",hint_set_power:"Set power sensor",hint_set_flow:"Set flow sensor",hint_open_helper:"Open helper settings",hint_dismiss:"Dismiss",hint_dismiss_title:"Hide this hint for good. “Show ignored suggestions again” brings it back.",hint_dismiss_event_title:"Hide this hint for this event only. A new one shows again.",hint_children_solar:"Maybe a solar feeds into this circuit: its meter then misses what the solar produces in it, so the children seem to use more.",hint_readme:"More in the README",hint_show_sensor:"Show sensor",hint_minutes:"{count} min",hint_hours:"{count} h",hint_gross_off_down:"{meter} went down by {drop} in the hour from {time} on {date}.",hint_gross_off_down_power:"{meter} went down by {drop} in the hour from {time} on {date}; its gross power gave {power}.",hint_gross_off_less:"{meter} counted {change} in the hour from {time} on {date}, clearly less than its gross power gave ({power}).",hint_gross_off_more:"{meter} counted {change} in the hour from {time} on {date}, clearly more than its gross power gave ({power}).",hint_gross_off_counted:"{meter} counted {change} in the hour from {time} on {date}.",hint_gross_off_input:"The meter {input} was probably reset or replaced: it fell to less than half in that hour, and the gross meter keeps that step. You can take the step out of the statistics in Developer tools → Statistics (see the README).",hint_gross_off_input_net:"The meter {input} was probably reset or replaced: it fell to less than half in that hour, and the gross meter keeps that step. A meter that counts both ways also goes down while the circuit exports, but rarely this far. You can take the step out of the statistics in Developer tools → Statistics (see the README).",hint_gross_off_solar_term:"Its helper for the solar’s energy counted clearly less than the solar itself in that hour: the solar’s power had no value (unknown, or unavailable for more than 10 minutes), or Home Assistant was not running. That solar energy is missing from the gross meter; there is nothing to fix.",hint_gross_off_sign:"The meter counts with energy counters, so it is probably right; its gross power is what differs. Either the power’s sign is wrong, or the meter stood still for a while and then caught up: such a one-off step leaves the hint by itself after 7 days. If the gross power shows the wrong sign, set the device’s power sensor to “None”: the meter keeps counting, only its live value goes. After saving, the hint goes away.",hint_gross_off_sign_power:"This gross meter counts its gross power, and that power went below 0. If the circuit’s power has the wrong sign, the meter counts wrong as well: build the gross meter again with the circuit’s power turned around. If a battery or something else feeds into the circuit, there is no fix: a gross meter cannot count that.",hint_gross_off_below_zero:"A gross consumption meter must not go below 0. Either something other than the solar feeds into the circuit (a battery, a second inverter), or its inputs are mixed up (drawn and returned swapped, or a Net meter that counts the other way). Build the gross meter again with the right method. A gross meter cannot count a battery that feeds in: then put the circuit’s own meter back with ⋮ → “Replace with …”.",hint_gross_off_unclear:"The statistics do not show why.",hint_gross_unknown:"{meter} had no value for {length} from {time} on {date}.",hint_gross_unknown_power:"{meter} could not count for {length} from {time} on {date}.",hint_gross_unknown_input:"{input} had no value then either, and the gross meter needs all of its sensors. Check that sensor.",hint_gross_unknown_inputs:"The gross meter needs all of its sensors; check the ones it is made of.",hint_solar_term_short:"On {date}, the helper {term} counted {term_energy} of this solar’s energy, clearly less than the solar itself ({source_energy}). The solar’s power had no value (unknown, or unavailable for more than 10 minutes), or Home Assistant was not running; the gross meters that use the helper miss that energy. There is nothing to fix; if it happens often, check the solar’s power sensor.",hint_solar_term_high:"On {date}, the helper {term} counted {term_energy} of this solar’s energy, clearly more than the solar itself ({source_energy}). The solar’s power may keep a number while nothing is produced (a value stuck overnight), it may measure something else (the DC or battery side), or the solar’s own energy counter booked part of the day late, across midnight. Check the solar’s power sensor.",solar_setup:"Solar feeds in here…",solar_setup_title:"Solar feeds into {name}",solar_setup_intro:"The solar feeds into this circuit, and the devices on it use its energy before it reaches the meter. So the meter shows less than they use, or even goes negative. The setup builds a gross meter: what the devices on this circuit really use.",solar_setup_no_solar:"The setup needs a solar source in the energy dashboard. Add one first, then start the setup again.",solar_setup_source:"Solar",solar_setup_set_solar_power:"Set power sensor of the solar",solar_setup_open_settings:"Open its settings",solar_setup_preview:"What is created",solar_setup_energy:"A template helper for the gross energy, {formula}:",solar_setup_offset:"The {offset} kWh are added so the gross meter starts above 0: Home Assistant’s energy settings flag a meter whose state is below 0. They do not change what it counts.",solar_setup_power:"A template helper for the gross power, {formula}:",solar_setup_text:"The helpers are created right away under Settings → Helpers. They are ordinary Home Assistant helpers and stay even if you undo the change or remove Energy Flow Mapper. The gross meter then takes the place of {name} in your draft, with its children and group, and the name you gave {name}, if any. It gets the gross power as its power sensor. Save as usual.",solar_setup_text_no_power:"The helpers are created right away under Settings → Helpers. They are ordinary Home Assistant helpers and stay even if you undo the change or remove Energy Flow Mapper. The gross meter then takes the place of {name} in your draft, with its children and group, and the name you gave {name}, if any. Save as usual.",solar_setup_button:"Set up",solar_setup_done:"Gross meter “{name}” created; it takes the place of {old} in the draft.",solar_setup_created_only:"Gross meter “{name}” created. It could not take the place of {old} in the draft; put it there with “Replace with …”.",solar_gross_name:"{name} gross",solar_gross_power_name:"{name} gross power",solar_setup_method:"How should the gross meter be built?",solar_method_em:"EM meter: gross = drawn − returned + solar",solar_method_em_hint:"For a meter that counts what the circuit draws and what it returns apart, like a Shelly Pro EM.",solar_method_plug:"Plug or switch: gross = energy − 2 × returned + solar",solar_method_plug_hint:"For a Shelly plug or switch whose “Energy” counts both directions.",solar_method_net:"Net meter: gross = meter + solar",solar_method_net_hint:"For a meter that counts backwards while the circuit feeds in.",solar_method_power:"From power: gross = integral of (circuit power + solar power)",solar_method_power_hint:"Right for every device whose circuit power has a sign; the energy is an estimate from power.",solar_method_suggested:"Suggested",reason_rule_shelly_em:"fits your device ({device})",reason_rule_shelly_plug:"fits your device ({device}): its “Energy” counts both directions",reason_rule_shelly_consumed:"fits your device ({device}): “Energy consumed” counts only what it draws",reason_rule_net_negative:"fits your meter: it went below 0 in the last days",reason_power_signed:"checked: its power went below 0 in the last days, so it has a sign",reason_unverified_against_rule:"not verified – this is not how the rule for your device counts, or not with the returned sensor it trusts; only pick this if you know your meter counts this way",reason_unverified_may_reset:"not verified – this counter may start again at 0 after a power cut",reason_unverified_net:"not verified – only pick this if your meter counts backwards while feeding in; it never went below 0 in the last days",reason_unverified_no_data:"not verified – a meter of it has no statistics in the last days; say below whether it starts again at 0 every day",reason_unverified_power_unsigned:"not verified – the circuit never fed in during the last days, so it is unclear whether its power has a sign",reason_net_needs_signed_meter:"not offered – the meter only counts up (total increasing), so Home Assistant would read each fall as a reset",reason_no_returned_sensor:"not offered – its device has no returned energy sensor",reason_daily_input:"not offered – a meter of it starts again at 0 every day",reason_unsupported_input:"not offered – a meter of it has no energy unit that can be read",reason_no_power:"not offered – it needs a power sensor for the circuit and one for the solar",reason_unusable_power:"not offered – the circuit’s power sensor is disabled or has no power unit that can be read",solar_setup_drawn:"Meter of what the circuit draws",solar_setup_returned:"Returned energy sensor",solar_setup_choose:"Choose …",solar_setup_disabled_option:"{entity} (disabled in Home Assistant)",solar_setup_disabled_sensor:"{entity} is disabled in Home Assistant. The setup does not enable it for you.",solar_setup_inputs:"Meters and their statistics",solar_setup_daily:"Starts again at 0 every day (periodic)",solar_setup_lifetime:"Keeps counting (never starts again at 0)",solar_setup_daily_locked:"Fixed: {evidence}.",solar_setup_daily_hint:"Preselected from the statistics; change it if you know better.",evidence_lifetime:"rose in the last days without starting again at 0",evidence_no_data:"no statistics in the last days",solar_setup_power_title:"Power",solar_setup_circuit_power:"Circuit: {entity} ({from})",solar_setup_solar_power:"Solar: {entity} ({from})",solar_setup_circuit_none:"Circuit: no power sensor",solar_setup_solar_none:"Solar: no power sensor",solar_setup_from_draft:"from your draft",solar_setup_from_saved:"saved",solar_setup_from_paired:"found on its device",solar_setup_live:"Now: circuit {circuit} + solar {solar} = {gross}",solar_setup_live_hint:"Check that this fits what is running right now: while the circuit feeds in, its power is negative.",solar_setup_invert:"Turn the circuit’s power around",solar_setup_invert_hint:"For a power sensor that is positive while the circuit feeds in.",solar_setup_power_history:"The new gross energy starts at 0 and has no history; it is an estimate from power.",solar_setup_counter_night:"{solar} has no power sensor, so its counter is used as it is. At night the gross meter may pause, and the night’s consumption then lands in the morning; the totals stay right.",solar_setup_hold:"While the solar is “unavailable”, its last power is held for up to 10 minutes, then it counts as 0. An “unknown” state and one restored after a restart count as 0 at once.",solar_setup_reuse:"Uses the existing solar energy helper {entity}.",solar_setup_role_solar_power:"A template helper for the solar’s power, 0 while it is offline:",solar_setup_role_solar_energy:"An integral helper for the solar’s energy, from that power:",solar_setup_role_energy_power:"An integral helper for the gross energy, from the gross power:",solar_term_power_name:"{name} (0 when offline)",solar_setup_retry:"Try again",solar_setup_check_again:"Check again",solar_setup_why_solar:"Choose a solar.",solar_setup_why_checking:"Still checking …",solar_setup_why_failed:"The check failed; try again.",solar_setup_why_method:"Choose how the gross meter is built.",solar_setup_why_blocked:"Solve the problem above first.",solar_setup_why_names:"Give every helper a name.",solar_setup_conflict:"Your energy settings changed meanwhile. The check was run again on them: look at it, then set up again.",error_solar_needs_power:"{entity_id} has no power sensor, and its counter may start again at 0. This solar needs a power sensor.",error_solar_needs_data:"{entity_id} has no power sensor, and its statistics do not show yet that its counter never starts again at 0 (it has to rise on two days). Set the solar’s power sensor, or wait a day or two.",error_no_safe_method:"No method fits {entity_id}: it needs a returned energy sensor on its device, a meter that counts backwards while feeding in, or power sensors for the circuit and the solar.",error_not_offered:"{entity_id} is not offered here (any more). The check was run again.",error_choose_returned:"Choose the returned energy sensor above.",error_input_disabled:"{entity_id} is disabled in Home Assistant. Enable it in its settings first; the setup does not enable it for you.",error_values_changed:"The values of {entity_id} changed meanwhile, so the starting value is no longer right. The check was run again: look at it, then set up again.",reason_gross_power_needs_signed:"No live power: the circuit’s power never went below 0 in the last days, so its sign is unclear",solar_setup_method_gone:"The chosen way is no longer possible – choose another one above.",solar_setup_power_refused_used:"{entity}, the power sensor of {owner} in your draft, is already used elsewhere in the energy dashboard or is a meter of this setup, so the setup cannot use it.",solar_setup_power_refused_not_power:"{entity}, the power sensor of {owner} in your draft, is not a power sensor (it needs the device class power and a unit like W or kW), so the setup cannot use it.",solar_setup_power_refused_ours:"{entity}, the power sensor of {owner} in your draft, is a gross power this setup made, so it would count the solar twice.",solar_setup_set_circuit_power:"Set power sensor of {name}",solar_setup_why_power:"Choose another power sensor first.",solar_setup_missing_power:"{name} has no power sensor.",evidence_unchecked:"not checked – the statistics could not be read",solar_setup_daily_question:"{name}: does it start again at 0 every day?",solar_term_energy_name:"{name} energy",solar_setup_power_not_kept:"The current power of {device} is not kept, because it is net. A live power cannot be added later; if you want one, set this up only once the circuit has fed in.",solar_setup_unusable_power:"{entity}, the power sensor of {name}, is disabled or has no power unit that can be read.",solar_block_free:"{solar}: where does it feed in?",solar_block_free_hint:"Drag it onto the circuit it feeds into, or onto Home if it feeds in at the house connection.",solar_block_strip:"A solar is not placed yet",solar_block_placed_title:"Drag it onto another circuit to move it; click for more.",solar_block_placed:"{solar} is placed at {device}.",solar_block_removed:"{solar} is no longer placed.",solar_place_text:"{solar} feeds into {device}. This is shown in the diagram only; the energy settings do not change.",solar_place_move:"To move it, drag the solar block onto another circuit.",solar_place_replace_hint:"The meter of {device} counts the solar. To go back to the real meter, replace it.",solar_place_remove:"Remove placement",solar_setup_place_only:"My meter already counts the solar: only place it here",solar_setup_intro_inner:"{solar} is placed at {place}, below {name}, and stays there. This sets up {name}, which measures more than that circuit but misses the solar as well.",solar_above_title:"Meters above this circuit",solar_above_intro:"These meters measure {name} and more. The energy of {solar} that is used in {name} never passes them, so they show too little unless they count it in some other way. Each ticked meter is replaced by a gross meter as well, in the same step.",solar_above_live:"Now {now} → new {then}.",solar_above_used:"The devices below it use {used}.",solar_above_used_part:"The devices below it use at least {used} (not all of them have a value).",solar_above_why_fed_in:"Sure: in the last 3 days its power was below 0 for hours while the sun was shining, so it does not count the solar.",solar_above_why_children:"Sure: compared with the devices below it over the last 3 days, it is short of the solar whenever the sun shines.",solar_above_why_counts:"Probably right as it is: over the last 3 days it shows what the devices below it use, with and without sun, so it seems to count the solar already. It can look the same when something that is not in your tree, such as a car charger, uses up the solar’s surplus; then tick it.",solar_above_why_device:"Sure by its device: it counts only what passes through it, and the solar’s energy used below does not.",solar_above_why_gross:"Sure: it is a gross meter made for another solar and does not contain this one.",solar_above_why_mismatch:"Not sure: its values do not fit the devices below it, with or without the solar. A battery or another solar that is not placed yet may feed in, a device may be in the wrong place, or its power sensor may be turned around. In that case set {name} up on its own (⋮ → “Solar feeds in here…”): there is a switch for it there.",solar_above_why_dark:"Not sure yet: the last 3 days had too little sun to see whether it counts the solar already. Look again after two sunny days, or decide with the points below.",solar_above_why_unknown:"Not sure: the last 3 days do not show whether it counts the solar already, for example because power values are missing. Look at the points below, then decide.",solar_above_sign:"Not preselected, because one thing is open: this meter has not fed in so far. When the solar produces more than is used, its power must go below 0. Most meters can do that: then tick it. A few only show how much flows, not in which direction; the new value would then be much too high.",solar_above_creates:"For every ticked meter the helpers “… gross” and “… gross power” are created as well.",solar_above_also:"{name} also misses {solars}. Set that up afterwards at its own circuit; {name} is then listed again.",solar_above_method:"How it is calculated",solar_above_blocked:"{name} is left out here; the rest can be set up. Once this is solved, set it up at {name} itself (⋮ → “Solar feeds in here…”).",solar_above_off:"Stays as it is. If it does not count {solar}, the untracked consumption below {name} stays too low while the sun shines, or goes below 0. You can do it later at {name} itself (⋮ → “Solar feeds in here…”).",solar_above_history:"A gross meter calculated from power starts at 0 and has no history. The old meter keeps its history in Home Assistant.",solar_above_check:"What to check",solar_above_check_value:"The new value should be what the devices below use, or somewhat more. If it is clearly lower, or about twice as high, leave the meter unticked.",solar_above_check_sun:"Compare while {solar} produces: without sun both values are the same, and nothing can be seen.",solar_above_check_counts:"Not sure whether a meter counts the solar already? Open the history of its power for a sunny day. If it falls when the sun comes out, or goes below 0, it does not count it: tick it. If it stays at what the devices use, leave it unticked.",solar_above_check_saved:"After saving, look at the untracked consumption around noon: a small amount is normal, clearly below 0 is not.",solar_above_check_keep:"Keep the original meters and their sensors in Home Assistant: the gross meters read them.",solar_setup_done_above:"Gross meters created; they take the places of {names} in the draft. Check and save.",hint_solar_above:"{solar} feeds in at {device}, below this meter, but this meter does not count it. While the sun shines it shows too little, and the untracked consumption below it is too low or goes below 0. Replace it with a gross meter as well; the solar stays at {device}.",hint_solar_above_unclear:"{solar} feeds in at {device}, below this meter, and it is not clear whether this meter counts it. Look at its power on a sunny day: if it falls when the sun comes out, or goes below 0, replace it with a gross meter as well. If it shows what the devices really use, all is well: dismiss this hint.",hint_solar_above_mismatch:"{solar} feeds in at {device}, below this meter, but the values of this meter do not fit the devices below it, with or without the solar. Its power sensor may be turned around, a battery or another solar that is not placed yet may feed in, or a device may be in the wrong place. Check that first. Then replace it with a gross meter as well, or dismiss this hint if the meter is right.",hint_solar_above_also:"The same goes for: {solars}.",hint_solar_above_setup:"Set up a gross meter…",solar_gross_more_name:"{name} + {solar}",solar_gross_more_power_name:"{name}, power",solar_above_blocked_returned:"{name} needs a returned energy sensor, and there is more than one or none that surely fits: it has to be chosen in the setup of {name} itself (⋮ → “Solar feeds in here…”).",solar_above_blocked_power:"{entity}, the power sensor of {name} in your draft, cannot be used to calculate. Choose another one for {name}.",hint_solar_here:"{solar} is placed here as if this meter counted it, but its power shows that it does not: while the sun shines, it is lower by what the solar produces. Set up a gross meter, or drag the solar block to where it really feeds in.",hint_solar_elsewhere:"{solar} is placed at {device}, but this meter still counts it, so it is counted twice. Replace this meter with the real one.",solar_block_pick:"Choose circuit…",solar_block_move:"Move to another circuit…",solar_pick_title:"Where does {solar} feed in?",solar_pick_hint:"Choose the circuit the solar feeds into.",solar_pick_none:"No circuit can take {solar} yet. Add the circuit it feeds into as a device first.",solar_howto_title:"Does a solar feed into a circuit?",solar_howto_text:"To show where it feeds in, add it as a source first: «Solar production» at the top, as Home Assistant has it. Its block then appears here, to drag onto its circuit.",solar_howto_button:"Add solar production",solar_place_home:"At the house connection (not in a circuit)",solar_block_at_home:"{solar} feeds in at the house connection.",solar_source_at_home:"Feeds in at the house connection.",solar_source_in:"Feeds into {device}.",battery_direction_hint:"This battery is measured per direction. Change it in the energy settings of Home Assistant.",rest_create:"Track as a device",rest_create_here:"Create as a device",rest_menu_title:"Untracked consumption of {parent}",rest_suffix:"untracked",rest_power_suffix:"power",rest_title:"Untracked consumption as a device",rest_text:"“{name}” becomes a device below {parent} and counts what the devices below it do not: {parent} minus {children}.",rest_text_home:"“{name}” becomes a top-level device and counts what no device covers: the home consumption minus {children}.",rest_power_yes:"Its power is calculated too, as “{helper}”.",rest_power_no:"No power: {parent} and every device below it need a power sensor for that.",rest_power_no_home:"No power: that needs a home meter with a power sensor, and a power sensor on every top-level device.",rest_follows:"The helpers are created right away and follow the energy settings by themselves. The device comes into your draft; Save adds it to the energy dashboard.",rest_check_unknown:"Not checked: whether a device below starts again at 0 every day could not be checked (the recorder did not answer). It is checked again when you create it.",rest_missing_now:"No value right now: {names}. What it uses counts as untracked until it is back; nothing else is affected.",rest_reason_no_parent:"This device is no longer in the draft.",rest_reason_no_children:"Nothing is included below it, so there is no untracked consumption.",rest_reason_no_home:"Without a home meter or a grid import, the home consumption is not known.",rest_reason_external:"An external statistic is involved, which a helper cannot read.",rest_reason_daily:"A meter it would count resets its counter every day: {meters}. So the untracked consumption cannot be counted reliably. Use a meter that keeps counting there, such as its total. If there is none, create a “Utility Meter” helper for it with “No cycle”.",rest_reason_exists:"It already has a device for its untracked consumption.",rest_created:"“{name}” created and added to the draft.",rest_add_power:"Add power",rest_power_added:"Power sensor “{name}” created and added to the draft.",rest_mark:"Untracked consumption of {parent}, kept up to date by Energy Flow Mapper",rest_auto_removed:"“{name}” is no longer needed: it is removed and its helpers are deleted.",rest_auto_power_removed:"“{name}” can no longer calculate its power, because {parent} or a device below it has no power sensor: its power sensor is removed and the power helper deleted.",rest_auto_power_removed_home:"“{name}” can no longer calculate its power, because that needs a home meter with a power sensor and a power sensor on every top-level device: its power sensor is removed and the power helper deleted.",rest_problem_power:"“{name}” cannot calculate its power any more, because {parent} or a device below it has no power sensor. The next save in the panel removes its power sensor and deletes the power helper.",rest_problem_power_home:"“{name}” cannot calculate its power any more, because that needs a home meter with a power sensor and a power sensor on every top-level device. The next save in the panel removes its power sensor and deletes the power helper.",rest_problem_not_counting:"{parent} already has another device for its untracked consumption, so “{name}” counts nothing. Remove one of them.",rest_problem_pending:"“{name}” waits for a value of a meter it cannot do without before it counts again.",rest_problem_no_parent:"The device “{name}” belongs to is no longer in the energy settings, so it counts nothing. Remove it.",rest_problem_no_children:"Nothing is included below {parent} any more, so “{name}” counts nothing. Remove it.",rest_problem_no_home:"Without a home meter or a grid import, the home consumption is not known, so “{name}” counts nothing.",rest_problem_external:"“{name}” counts nothing: an external statistic is involved, which a helper cannot read. Remove it, or use a sensor instead of the external statistic.",rest_problem_daily:"“{name}” counts nothing: a meter it uses ({parent}, a device below or a source) resets its counter every day. Remove it, or use a meter that keeps counting.",rest_problem_daily_meters:"“{name}” counts nothing: a meter it uses resets its counter every day: {meters}. Use a meter that keeps counting there, or remove “{name}”.",rest_problem_unknown:"“{name}” cannot count right now.",rest_problem_id_taken:"“{name}” cannot be made again: another entity has its entity ID now. Rename that entity, or remove this device.",rest_removed_outside:"“{name}” is no longer in the energy settings. Delete its helpers?",rest_power_unused:"“{power}” is no longer the power sensor of “{name}”, so it counts nothing. Set it as its power sensor again, or delete the helper?",rest_delete_helpers:"Delete helpers",rest_delete_power_helper:"Delete power helper",rest_helpers_deleted:"The helpers of “{name}” are deleted.",rest_power_helper_deleted:"The power helper of “{name}” is deleted.",rest_sync_failed:"“{name}” could not be updated: its helpers may not match the energy settings until a retry works.",rest_sync_failed_many:"{count} rest devices could not be updated: their helpers may not match the energy settings until a retry works.",rest_retry:"Retry",rest_sync_done:"Rest devices updated.",error_rest_no_parent:"This device is not in the saved energy settings, so it has no untracked consumption to show.",error_rest_no_children:"Nothing is included below this device, so there is no untracked consumption to show.",error_rest_no_home:"The energy settings have no home meter and no grid or solar source to calculate the home consumption from.",error_rest_external:"An input is an external statistic, which a helper cannot read. Its untracked consumption cannot be calculated.",error_rest_daily:"A meter involved resets its counter every day: {meters}. So the untracked consumption cannot be calculated reliably. Use a meter that keeps counting there, such as its total. If there is none, create a “Utility Meter” helper for it with “No cycle”.",error_rest_exists:"This device already has a rest device.",error_rest_inputs_unavailable:"No value of {meters}, now or from before, so there is nothing to count from. Check in Home Assistant whether it is available, then try again.",error_rest_unknown:"This is not a rest device made by Energy Flow Mapper that is in the saved energy settings.",error_rest_power_exists:"This rest device already has a power sensor.",error_rest_no_power:"The device or one of the devices below it has no power sensor, so there is no power to calculate.",error_rest_name_empty:"The name must not be empty.",error_rest_not_removed:"This rest device is still in the energy settings, or it is not one made by Energy Flow Mapper. Only the helpers of a rest device removed from the energy settings can be deleted here.",error_rest_power_in_use:"This power helper is still the power sensor of its rest device, or it is not one made by Energy Flow Mapper. Only a power helper its device no longer uses can be deleted here."},Es={de:{title:"Energy Flow Mapper",menu:"Menü",more:"Mehr",reload:"Neu laden",undo:"Letztes Speichern rückgängig machen",backups:"Sicherungen",loading:"Wird geladen …",load_failed:"Die Energie-Einstellungen konnten nicht geladen werden.",sources_hint:"Zieh einen freien Sensor auf eine Quelle oder tippe eine Quelle an. Preise änderst du in den Energie-Einstellungen.",open_energy_settings:"Energie-Einstellungen",role_import:"Netz-Bezug",role_export:"Einspeisung",role_production:"Solar-Ertrag",role_discharge:"Batterie entladen",role_charge:"Batterie laden",role_from_grid:"Batterie laden aus dem Netz",role_from_solar:"Batterie laden aus Solar",role_to_home:"Batterie entladen ins Haus",role_to_grid:"Batterie entladen ins Netz",role_gas:"Gas",role_water:"Wasser",role_home:"Hauszähler",diagram:"Energiefluss",zoom_hint:"Zoomen mit dem Mausrad oder zwei Fingern, Ziehen auf freier Fläche verschiebt.",zoom_in:"Vergrössern",zoom_out:"Verkleinern",fit:"Einpassen",orientation_label:"Ausrichtung",orientation_horizontal:"Horizontal",orientation_vertical:"Vertikal",role_battery:"Batterie",home_measured:"{power} gemessen",home_stale:"{name}: Daten nicht aktuell genug",home_calculated:"{power} berechnet",period_label:"Zeitraum",period_now:"Jetzt",period_today:"Heute",period_week:"7 Tage",period_month:"30 Tage",energy_loading:"Verbrauch wird geladen …",detail_energy:"Energie im Zeitraum",devices_hint:"Zieh ein Gerät auf ein anderes, um es dort unterzuordnen, oder nutze das ⋮-Menü.",home:"Zuhause",untracked:"Nicht erfasster Verbrauch",untracked_without_one:"ohne {name}",untracked_without_many:"ohne {count} Geräte",untracked_missing_title:"Ohne Wert: {names}",free_sensors:"Freie Sensoren",free_collapse:"Freie Sensoren einklappen",free_expand:"Freie Sensoren ausklappen",free_sensors_hint:"Energiezähler, die noch nicht im Energie-Dashboard sind.",free_contained:"In Zählern enthalten",free_contained_hint:"Diese Sensoren stecken schon in einem Zähler deiner Energie-Einstellungen. Prüfe das, bevor du einen davon auch hinzufügst.",free_contained_in:"steckt in {meter}",search:"Suchen",no_candidates:"Keine freien Energie-Sensoren.",add:"Hinzufügen",add_title:"{name} hinzufügen unter …",with_power:"Leistungssensor: {entity}",actions:"Aktionen für {name}",move:"Verschieben nach …",move_title:"{name} verschieben nach …",top_level:"Oberste Ebene (Zuhause)",no_targets:"Für dieses Gerät gibt es keinen anderen Platz.",rename:"Umbenennen …",rename_title:"{name} umbenennen",replace_with:"Ersetzen durch …",replace_title:"{name} ersetzen durch …",replace_hint:"Übernimmt Platz, Untergeräte, Gruppe und den Namen, den du gesetzt hast.",replace_none:"Keine freien Sensoren",name_label:"Name",name_hint:"Leer lassen, um den Namen der Entity zu verwenden.",remove:"Aus dem Energie-Dashboard entfernen",use_as_home_meter:"Als Hauszähler verwenden",remove_hint:"Seine Untergeräte rücken eine Ebene nach oben.",cancel:"Abbrechen",ok:"OK",close:"Schliessen",news_title:"Neu in {version}:",news_text:"Fällt ein Gerät aus, zählt «Nicht erfasst» trotzdem weiter.",news_details:"Details",details:"Details",select_hint:"Wähle ein Gerät, um Details zu sehen.",detail_statistic:"Statistik",detail_power_sensor:"Leistungssensor",detail_device:"Gerät",detail_area:"Bereich",detail_power:"Leistung jetzt",detail_untracked:"Von den Untergeräten nicht erfasst",detail_issues:"Probleme",none:"–",change_one:"1 Änderung",change_other:"{count} Änderungen",discard:"Verwerfen",save:"Speichern",confirm_title:"Änderungen speichern?",confirm_errors:"Behebe zuerst diese Probleme:",confirm_kept:"Diese Probleme waren schon vorher in deinen Energie-Einstellungen. Sie bleiben, wie sie sind, und verhindern das Speichern nicht:",confirm_kept_rejected:"Diese Probleme waren schon vorher in deinen Energie-Einstellungen:",confirm_warnings:"Bitte beachten:",checking:"Wird geprüft …",saving:"Wird gespeichert …",saved:"Gespeichert. Die vorherigen Einstellungen wurden gesichert.",nothing_to_save:"Es hat sich nichts geändert.",diff_added:"{name} hinzugefügt",diff_added_under:"{name} hinzugefügt unter {to}",diff_removed:"{name} entfernt",diff_moved:"{name} verschoben unter {to}",diff_moved_top:"{name} auf die oberste Ebene verschoben",diff_renamed:"{name} umbenannt in «{to}»",diff_renamed_reset:"{name} verwendet wieder den Namen der Entity",diff_rate:"Leistungssensor von {name} geändert",issue_cycle:"Teil einer Schleife von Geräten",issue_self_parent:"Sich selbst untergeordnet",issue_duplicate:"Mehrfach eingetragen",issue_missing_parent:"Sein vorgelagertes Gerät ist nicht im Energie-Dashboard",issue_source_and_device:"Wird auch als Quelle verwendet",issue_statistic_missing:"Statistik nicht gefunden",issue_not_energy_unit:"Die Einheit {unit} ist keine Energie-Einheit",issue_children_exceed_parent:"Seine Untergeräte verbrauchen mehr als dieses Gerät",issue_devices_exceed_home:"Die Geräte verbrauchen mehr als das Zuhause",issue_counted_twice:"Steckt auch im Zähler eines anderen Geräts, ist aber nicht darunter eingeordnet",issue_counted_twice_in:"Steckt schon in {meter}, ist aber nicht darunter eingeordnet",ha_reports:"Meldungen von Home Assistant",coverage_toggle:"Abdeckung",types_toggle:"Helfer markieren",type_sensor:"Sensor",type_helper:"Helfer",type_helper_kind:"Helfer: {kind}",type_integral:"Integral",type_group:"Gruppe",type_template:"Template",type_utility_meter:"Verbrauchszähler",type_external:"Externe Statistik",detail_type:"Art",coverage_percent:"{percent} % von Geräten erfasst",coverage_over:"über 100 % von Geräten erfasst",coverage_below_one:"< 1 % von Geräten erfasst",suggestion_text:"Vorschlag: enthalten in {parent}",suggestion_apply:"Übernehmen",suggestion_ignore:"Ignorieren",suggestion_apply_all:"Alle Vorschläge übernehmen",suggestion_show_ignored:"Ignorierte Vorschläge wieder zeigen",export_image:"Als Bild speichern",export_title:"Diagramm als Bild speichern",export_hide_names:"Namen ausblenden",export_hide_hint:"Geräte heissen dann Gerät 1, 2, …; Bereiche und Sensornamen fehlen.",export_save:"Speichern",export_device:"Gerät {n}",export_footer:"Energy Flow Mapper · {tab} · {period} · {time}",export_draft:"Entwurf, nicht gespeichert",export_failed:"Das Bild konnte nicht erstellt werden.",backups_title:"Sicherungen",backups_empty:"Noch keine Sicherungen. Vor jedem Speichern wird eine angelegt.",backup_by:"von {user}",restore:"Wiederherstellen",restore_confirm:"Die Sicherung vom {date} wiederherstellen? Die aktuellen Einstellungen werden vorher gesichert.",undo_confirm:"Die Einstellungen von vor dem letzten Speichern ({date}) wiederherstellen? Die aktuellen Einstellungen werden vorher gesichert.",draft_lost:"Deine ungespeicherten Änderungen gehen dabei verloren.",restored:"Sicherung wiederhergestellt.",summary_added:"{count} hinzugefügt",summary_removed:"{count} entfernt",summary_moved:"{count} verschoben",summary_renamed:"{count} umbenannt",summary_rate:"{count} mit neuem Leistungs- oder Durchflusssensor",summary_restored:"Sicherung wiederhergestellt",error_conflict:"Die Energie-Einstellungen oder Gruppen wurden in der Zwischenzeit an anderer Stelle geändert. Sie wurden neu geladen; prüfe deine Änderungen und speichere noch einmal.",error_not_loaded:"Energy Flow Mapper ist nicht geladen.",error_unsupported_energy_api:"Die Energie-Einstellungen dieser Home-Assistant-Version werden nicht unterstützt. Zum Schutz deiner Einstellungen ist der Editor deaktiviert.",assign_title:"{role} zuweisen",assign_hint:"Wähle einen freien Energiezähler.",battery_title:"Batterie: Zähler fürs Laden",battery_hint:"{name} misst das Entladen. Wähle den Zähler, der das Laden misst.",source_assign:"Sensor zuweisen …",source_replace:"Sensor ersetzen …",source_remove:"Als Quelle entfernen",power_only:"Nur Leistung",power_only_hint:"Diese Leistungssensoren haben keinen Energiezähler. «Zähler anlegen» erstellt sofort einen Integral-Helfer; er bleibt auch ohne Energy Flow Mapper bestehen.",create_meter:"Zähler anlegen",create_meter_title:"Energiezähler für {name} anlegen?",create_meter_text:"Der Helfer «{helper}» wird sofort unter Einstellungen → Helfer angelegt. Er ist ein normaler Home-Assistant-Helfer und bleibt auch bestehen, wenn du Energy Flow Mapper entfernst. Sein Zähler kommt danach in deinen Entwurf.",creating:"Wird angelegt …",meter_created:"Zähler «{name}» angelegt und zum Entwurf hinzugefügt.",energy_suffix:"Energie",external_statistic:"Externe Statistik",created_by:"Von Energy Flow Mapper angelegt",detail_helper:"Helfer",diff_source_added:"{name} als {role} zugewiesen",diff_source_removed:"{name} als {role} entfernt",summary_source_added:"{count} als Quelle zugewiesen",summary_source_removed:"{count} als Quelle entfernt",diff_source_rate:"Leistungssensor von {name} ({role}) geändert",diff_source_rate_flow:"Durchflusssensor von {name} ({role}) geändert",summary_source_rate:"{count} Quelle(n) mit neuem Leistungs- oder Durchflusssensor",issue_duplicate_source:"Von mehreren Quellen verwendet",error_unknown_source:"Dieser Sensor ist keine Quelle im Energie-Dashboard.",error_invalid_power_config:"Dieser Leistungssensor passt nicht zu dieser Quelle.",error_home_exists:"Es gibt schon einen Hauszähler.",error_home_not_supported:"Diese Home-Assistant-Version kennt keinen Hauszähler; dafür braucht es 2026.11 oder neuer.",error_not_a_power_candidate:"Dieser Sensor ist kein Leistungs- oder Durchflusssensor ohne Zähler.",error_integral_failed:"Der Helfer für den Zähler konnte nicht angelegt werden.",confirm_rejected:"Home Assistant akzeptiert diese Einstellungen nicht:",source_last_meter:"Das ist der letzte Zähler dieses Netzanschlusses. Entfernst du ihn, wird der Anschluss mit seinen Preisen entfernt.",error_invalid_changes:"Der Entwurf hat Fehler und wurde nicht gespeichert.",error_restore_invalid:"Diese Sicherung kann nicht wiederhergestellt werden: Zusammen mit den aktuellen Energie-Einstellungen gäbe es Fehler ({issues}). Es wurde nichts geändert.",error_device_exists:"Dieses Gerät ist bereits im Energie-Dashboard.",error_unknown_device:"Ein Gerät aus deinem Entwurf ist nicht mehr im Energie-Dashboard. Verwirf den Entwurf und versuche es noch einmal.",error_unknown_change:"Diese Änderung wird nicht unterstützt.",error_backup_not_found:"Diese Sicherung gibt es nicht mehr.",error_rejected_by_home_assistant:"Home Assistant hat die Einstellungen abgelehnt: {error}",backups_hint:"Gespeichert im Konfigurationsordner von Home Assistant und damit in jedem Home-Assistant-Backup enthalten. Exportiere eine Datei, um eine Kopie woanders aufzubewahren.",export_current:"Aktuelle Einstellungen exportieren",import_file:"Aus Datei importieren …",export:"Exportieren",import_title:"{file} importieren",import:"Importieren",import_unchanged:"Diese Datei enthält deine aktuellen Einstellungen. Es gibt nichts zu importieren.",import_invalid_file:"Diese Datei konnte nicht gelesen werden. Wähle eine Datei, die Energy Flow Mapper exportiert hat.",imported:"Importiert. Die bisherigen Einstellungen wurden gesichert.",summary_imported:"Datei importiert",error_invalid_import:"Diese Datei ist kein Export von Energy Flow Mapper.",error_unknown:"Fehler: {message}",tabs_label:"Teil des Energie-Dashboards",tab_electricity:"Strom",tab_gas:"Gas",diagram_gas:"Gaszähler",free_sensors_hint_gas:"Gaszähler, die noch nicht im Energie-Dashboard sind.",no_candidates_gas:"Keine freien Gaszähler.",assign_hint_gas:"Wähle einen freien Gaszähler.",tab_water:"Wasser",diagram_water:"Wasserfluss",free_sensors_hint_water:"Wasserzähler, die noch nicht im Energie-Dashboard sind.",no_candidates_water:"Keine freien Wasserzähler.",assign_hint_water:"Wähle einen freien Wasserzähler.",with_flow:"Durchflusssensor: {entity}",detail_flow_sensor:"Durchflusssensor",detail_flow:"Durchfluss jetzt",detail_volume:"Wasser im Zeitraum",issue_not_water_unit:"Die Einheit {unit} ist keine Wasser-Einheit",diff_water:"Wasser: {text}",diff_rate_water:"Durchflusssensor von {name} geändert",undo_change:"Änderung zurücknehmen",undo_change_hint:"Die letzte Änderung des Entwurfs zurücknehmen (Strg+Z)",draft_restored:"Deine ungespeicherten Änderungen wurden wiederhergestellt.",draft_outdated:"Deine ungespeicherten Änderungen konnten nicht wiederhergestellt werden, weil die Energie-Einstellungen inzwischen geändert wurden.",blocked_one:"1 Problem verhindert das Speichern",blocked_other:"{count} Probleme verhindern das Speichern",blocked_hint:"Auf «Speichern» klicken, um die Probleme zu sehen.",show_block:"Zeigen",change_undone:"Letzte Änderung zurückgenommen.",flow_only:"Nur Durchfluss",flow_only_hint:"Diese Durchflusssensoren haben keinen Wasserzähler. «Zähler anlegen» erstellt sofort einen Integral-Helfer; er bleibt auch ohne Energy Flow Mapper bestehen.",create_water_meter_title:"Wasserzähler für {name} anlegen?",create_water_meter_text:"Der Helfer «{helper}» wird sofort unter Einstellungen → Helfer angelegt. Er zählt den Durchfluss zu Wasser zusammen (L/min zu Litern, m³/h zu m³) und wird als Wasser angezeigt. Er ist ein normaler Home-Assistant-Helfer und bleibt auch, wenn du Energy Flow Mapper entfernst. Sein Zähler kommt danach in deinen Entwurf.",water_suffix:"Wasser",free_sensors_hint_gas_sources:"Gaszähler, die noch nicht im Energie-Dashboard sind. Gas-Geräte gibt es erst ab Home Assistant 2026.12; bis dahin nur Gaszähler.",diagram_gas_flow:"Gasfluss",detail_volume_gas:"Gas im Zeitraum",issue_not_gas_unit:"Die Einheit {unit} ist keine Gas-Einheit",diff_gas:"Gas: {text}",flow_only_hint_gas:"Diese Durchflusssensoren haben keinen Gaszähler. «Zähler anlegen» erstellt sofort einen Integral-Helfer; er bleibt auch ohne Energy Flow Mapper bestehen.",create_gas_meter_title:"Gaszähler für {name} anlegen?",create_gas_meter_text:"Der Helfer «{helper}» wird sofort unter Einstellungen → Helfer angelegt. Er zählt den Durchfluss zu Gas zusammen (m³/h zu m³) und wird als Gas angezeigt. Er ist ein normaler Home-Assistant-Helfer und bleibt auch, wenn du Energy Flow Mapper entfernst. Sein Zähler kommt danach in deinen Entwurf.",gas_suffix:"Gas",sum_rate_source_gas:"Keine Durchflusssumme: Der Durchfluss einer Gas-Quelle lässt sich nicht zu einer Durchflusssumme zusammenzählen.",error_gas_devices_not_supported:"Diese Home-Assistant-Version kennt keine Gas-Geräte; dafür braucht es 2026.12 oder neuer.",find_device:"Gerät suchen",find_none:"Kein Treffer",find_count:"{index} von {count}",find_next:"Weiter",card_empty:"Noch keine Geräte im Energie-Dashboard.",card_root_missing:"Dieses Gerät ist nicht mehr im Energie-Dashboard. Wähle in den Karten-Einstellungen ein anderes.",card_root_group_missing:"Diese Gruppe gibt es nicht mehr. Wähle in den Karten-Einstellungen einen anderen Start.",card_root_all:"Ganzes Zuhause",card_root_group:"Gruppe: {name}",card_root_group_in:"Gruppe: {name} (in {parent})",card_stale:"Aktualisieren fehlgeschlagen, die letzten Werte werden angezeigt.",card_field_title:"Titel (leer: kein Titel)",card_field_kind:"Anzeigen",card_field_root:"Start bei",card_field_show_sources:"Quellen anzeigen",card_field_show_untracked:"Nicht erfassten Verbrauch anzeigen",card_field_show_coverage:"Anzeigen, wie viel die Geräte erfassen",card_field_show_types:"Helfer und externe Statistiken markieren",card_colors:"Farben",card_source_colors:"Quellen-Farben",card_color_devices:"Geräte",card_color_groups:"Gruppen",card_color_background:"Block-Hintergrund",card_color_border:"Block-Rahmen",card_color_text:"Text",select_mode:"Auswählen",select_done:"Fertig",select_mode_hint:"Tippe Blöcke an, um sie zum Gruppieren auszuwählen. Strg+Klick geht auch.",selected_count:"{count} ausgewählt",group_selection:"Gruppieren",clear_selection:"Auswahl aufheben",group_parents_hint:"Nur Geräte mit demselben Elternteil",group_name_title:"Neue Gruppe benennen",group_devices_one:"1 Gerät",group_devices_other:"{count} Geräte",group_actions:"Aktionen für Gruppe {name}",diff_group_created:"Gruppe «{name}» erstellt ({devices})",diff_group_renamed:"Gruppe «{from}» umbenannt in «{to}»",diff_group_dissolved:"Gruppe «{name}» aufgelöst",diff_group_changed:"Gruppe «{name}» geändert ({devices})",summary_group_created:"{count} Gruppe(n) erstellt",summary_group_renamed:"{count} Gruppe(n) umbenannt",summary_group_dissolved:"{count} Gruppe(n) aufgelöst",summary_group_changed:"{count} Gruppe(n) geändert",export_group:"Gruppe {n}",error_unknown_group:"{stat} ist keine Gruppe.",error_group_parents_differ:"{stat} gehört nicht unter dasselbe Gerät wie diese Gruppe.",error_group_loop:"Eine Gruppe kann nicht in sich selbst oder unter eines ihrer eigenen Geräte verschoben werden ({stat}).",error_group_name_empty:"Eine Gruppe braucht einen Namen.",error_group_name_taken:"Hier gibt es schon eine Gruppe mit dem Namen {stat}.",error_group_exists:"Die Gruppe {stat} gibt es schon.",group_dissolve:"Gruppe auflösen",suggest_groups:"Gruppen aus Bereichen vorschlagen",suggest_groups_none:"Keine Gruppen vorzuschlagen: Keine zwei ungruppierten Geräte unter demselben Elternteil liegen im selben Bereich.",sum_create:"Summen-Zähler erstellen",sum_create_button:"Erstellen",sum_members:"Sensoren in der Summe",sum_fixed_hint:"Alle Geräte der Gruppe sind in der Summe; weitere Sensoren kannst du hinzufügen.",sum_add:"Sensor hinzufügen",sum_remove:"{name} aus der Summe entfernen",sum_no_sensors:"Es kann kein weiterer Sensor hinzugefügt werden.",sum_blocked:"Die markierten Sensoren können nicht summiert werden, darum kann der Summen-Zähler nicht erstellt werden.",sum_text:"Der Helfer «{helper}» wird sofort unter Einstellungen → Helfer angelegt und zählt diese Sensoren zusammen. Er ist ein normaler Home-Assistant-Helfer und bleibt auch bestehen, wenn du die Änderung zurücknimmst oder Energy Flow Mapper entfernst. Sein Zähler kommt danach in deinen Entwurf; alle Geräte der Summe kommen unter ihn, Quellen bleiben Quellen.",sum_text_replace:"Der Helfer «{helper}» wird sofort unter Einstellungen → Helfer angelegt und zählt diese Sensoren zusammen. Er ist ein normaler Home-Assistant-Helfer und bleibt auch bestehen, wenn du die Änderung zurücknimmst oder Energy Flow Mapper entfernst. Sein Zähler tritt danach in deinem Entwurf an die Stelle von {name}, mit dessen Unterzählern; Quellen bleiben Quellen.",sum_rate_hint:"Alle Zähler der Summe haben einen Leistungssensor, darum zählt ein zweiter Helfer «{helper}» ihre Leistung zusammen.",sum_rate_hint_water:"Alle Zähler der Summe haben einen Durchflusssensor, darum zählt ein zweiter Helfer «{helper}» ihren Durchfluss zusammen.",sum_rate_missing:"Keine Leistungssumme, weil diese keinen Leistungssensor haben: {names}.",sum_rate_missing_water:"Keine Durchflusssumme, weil diese keinen Durchflusssensor haben: {names}.",sum_rate_source_sign:"Keine Leistungssumme: Die Leistung von Netz und Batterie lässt sich nicht zusammenzählen, weil ihr Vorzeichen von der Richtung abhängt.",sum_rate_source_water:"Keine Durchflusssumme: Der Durchfluss einer Wasser-Quelle lässt sich nicht zu einer Durchflusssumme zusammenzählen.",sum_replace:"{name} ersetzen",sum_replace_reason:"Er ist schon Teil der Summe; unter dem neuen Zähler würde er doppelt gezählt.",sum_created:"Summen-Zähler «{name}» erstellt und zum Entwurf hinzugefügt.",sum_solar_use_setup:"Ein Summen-Zähler mit einer Solaranlage braucht die geführte Einrichtung «Solar speist hier ein…»: Nur sie prüft, wie dein Stromkreis-Zähler zählt, damit nichts doppelt oder falsch gezählt wird. Darum wird diese Summe nicht erstellt.",sum_member_unchecked:"Nicht geprüft: zu wenig Statistiken, um zu sehen, ob er wieder bei 0 beginnt",sum_periodic_solar:"Für eine Solaranlage in einem Stromkreis baut «Solar speist hier ein…» stattdessen den Brutto-Zähler.",sum_periodic_way:"Was du tun kannst: Nimm stattdessen den Gesamtzähler des Geräts (seit Inbetriebnahme), oder erstelle einen Zähler aus seinem Leistungssensor (ein Integral-Helfer unter Einstellungen → Geräte & Dienste → Helfer).",sum_mixed_total:"Ein Zähler mit total (ein Brutto- oder Netto-Zähler, der auch fallen kann) lässt sich nicht mit Zählern summieren, die nur steigen (total_increasing): Home Assistant nähme die Summe nicht als Zähler an. Lass diese Geräte stattdessen einzeln im Baum.",sum_state_class_list:"Zustandsklassen: {list}.",sum_solar_save_first:"{names}: Eine Solaranlage wurde nur in deinem Entwurf geändert (hinzugefügt, entfernt oder mit einem anderen Leistungssensor). Speichere zuerst, dann erstelle die Summe.",sum_solar_no_device:"Die Summe hat kein Gerät, in das die Solaranlage einspeisen könnte. Entferne die Solaranlage aus der Summe.",sum_solar_is:"Eine Solaranlage oder ein Teil davon: {names}.",sum_solar_open_setup:"Solaranlage für {name} einrichten",sum_solar_one_device:"Die Einrichtung baut den Brutto-Zähler des Geräts, in das die Solaranlage einspeist; er bleibt danach ein eigenes Gerät. Summiere die anderen Geräte ohne die Solaranlage.",sum_solar_holders:"Enthalten schon eine Solaranlage: {names}. Ist einer davon schon ein Brutto-Zähler (Verbrauch mit seiner eigenen Solaranlage), markiere ihn unten; sonst entferne ihn aus der Summe.",sum_solar_holders_group:"Enthalten schon eine Solaranlage: {names}. Ist einer davon schon ein Brutto-Zähler (Verbrauch mit seiner eigenen Solaranlage), markiere ihn unten; sonst nimm ihn zuerst aus der Gruppe: Jedes Gerät einer Gruppe ist in ihrer Summe.",sum_solar_no_device_group:"Die Summe hat kein Gerät, in das die Solaranlage einspeisen könnte. Nimm die Solaranlage zuerst aus der Gruppe: Jedes Gerät einer Gruppe ist in ihrer Summe.",sum_solar_one_device_group:"Die Einrichtung baut den Brutto-Zähler des Geräts, in das die Solaranlage einspeist; er bleibt danach ein eigenes Gerät. Nimm die Solaranlage zuerst aus der Gruppe und summiere dann die Gruppe.",sum_solar_group_move:"Nimm die Solaranlage zuerst aus der Gruppe: Jedes Gerät einer Gruppe ist in ihrer Summe.",sum_gross_ok:"{name} ist schon ein Brutto-Zähler (Verbrauch mit Solar) – trotzdem summieren",sum_periodic:"Diese Zähler beginnen ab und zu (zum Beispiel täglich) wieder bei 0, darum kann die Summe nicht erstellt werden: Mit ihnen fiele sie bei jedem ihrer Neustarts, und Home Assistant würde die ganze Summe nochmals zählen. Entferne sie aus der Summe.",sum_periodic_member:"{name}: {evidence}",sum_check_unknown:"Nicht geprüft: Ob ein Zähler täglich wieder bei 0 beginnt, liess sich nicht prüfen (der Recorder hat nicht geantwortet). Du kannst die Summe trotzdem erstellen.",sum_check_retry:"Erneut prüfen",sum_checking:"Wird geprüft, ob ein Zähler täglich wieder bei 0 beginnt …",sum_need_name:"Gib dem Helfer einen Namen.",sum_need_member:"Füge mindestens einen Sensor hinzu.",evidence_utility_meter:"ein Verbrauchszähler-Helfer, der periodisch zurückgesetzt wird",evidence_last_reset:"sein Startzeitpunkt (last_reset) wechselt",evidence_drop:"fiel am {date} um {time} von {before} auf {after}",evidence_statistics:"seine Statistiken zeigen, dass er wieder bei 0 beginnt",sum_reason_external:"Externe Statistik: Ein Helfer kann sie nicht summieren",sum_reason_not_sensor:"Kein Sensor",sum_reason_unavailable:"In Home Assistant nicht gefunden",sum_reason_device_class:"Geräteklasse ist nicht {device_class}",sum_reason_state_class:"Zustandsklasse ist nicht total oder total_increasing",power_suffix:"Leistung",flow_suffix:"Durchfluss",error_sum_not_possible:"{entity} kann nicht summiert werden: Es muss ein Sensor mit der passenden Geräteklasse und der Zustandsklasse total oder total_increasing sein.",error_sum_state_classes_differ:"Die Sensoren haben nicht alle dieselbe Zustandsklasse (total oder total_increasing), darum würde ihre Summe nicht als Zähler akzeptiert.",error_sum_failed:"Der Summen-Zähler konnte nicht erstellt werden.",error_sum_member_rest:"{entity} ist der nicht erfasste Verbrauch eines Geräts (ein Restgerät). Es kann nicht Teil einer Summe sein: Die Summe würde sich selbst zählen.",error_sum_with_solar:"{entity} ist ein Solarzähler oder enthält einen. Ein Summen-Zähler mit einer Solaranlage braucht stattdessen die geführte Einrichtung «Solar speist hier ein…».",error_template_failed:"Der Template-Helfer für den Zähler konnte nicht erstellt werden.",error_returned_disabled:"Der Sensor für zurückgespeiste Energie {entity_id} ist deaktiviert. Aktiviere ihn zuerst in seinen Entitätseinstellungen in Home Assistant.",error_daily_without_power:"{entity_id} fängt jeden Tag wieder bei 0 an; darum könnte nur «Aus der Leistung» den Brutto-Zähler bauen, und das braucht einen Leistungssensor für den Kreis und einen für die Solaranlage.",error_solar_already_in_meter:"{entity_id} zählt die Solaranlage schon mit, ein Brutto-Zähler würde sie also doppelt zählen. Verwende ihn so, wie er ist, oder nimm die Solaranlage zuerst aus der Summe.",error_unsupported_input:"{entity_id} kann nicht im Brutto-Zähler verwendet werden: Es braucht einen Sensor mit einer Energie- oder Leistungseinheit.",error_daily_check_failed:"Die Prüfung, ob die Zähler von {entity_id} jeden Tag wieder bei 0 beginnen, konnte nicht laufen: Der Recorder hat nicht rechtzeitig geantwortet. Versuche es gleich noch einmal.",error_input_not_ready:"{entity_id} hat gerade keinen Wert, darum kann der Startwert des Brutto-Zählers nicht festgelegt werden. Versuche es wieder, wenn er einen Wert meldet.",discard_title:"Entwurf verwerfen?",discard_confirm:"Alle {count} Änderungen des Entwurfs gehen verloren. Das lässt sich nicht rückgängig machen.",tools:"Werkzeuge",help:"Hilfe",sum_name_exists:"Es gibt schon eine Entität namens «{name}». Der neue Helfer bekäme denselben Namen; wähle einen anderen, damit du sie unterscheiden kannst.",power_sensor:"Leistungssensor …",flow_sensor:"Durchflusssensor …",power_variant_single:"Standard",power_variant_inverted:"Invertiert",power_variant_two:"Zwei Sensoren",power_none:"Keiner",power_same_device:"Gleiches Gerät",power_sensor_label:"Leistungssensor",flow_sensor_label:"Durchflusssensor",power_variant_single_grid:"Ein Sensor: positiv bei Netzbezug, negativ bei Einspeisung.",power_variant_inverted_grid:"Ein Sensor mit umgekehrtem Vorzeichen: positiv bei Einspeisung, negativ bei Netzbezug.",power_variant_two_grid:"Je ein Sensor für Bezugs- und Einspeiseleistung, beide positiv.",power_variant_single_battery:"Ein Sensor: positiv beim Entladen, negativ beim Laden.",power_variant_inverted_battery:"Ein Sensor mit umgekehrtem Vorzeichen: positiv beim Laden, negativ beim Entladen.",power_variant_two_battery:"Je ein Sensor für Entlade- und Ladeleistung, beide positiv.",hints:"Hinweise",hint_returned_energy:"Sein Gerät zählt auch zurückgespeiste Energie ({entity}). Wenn eine Solaranlage in diesen Stromkreis einspeist, sieht dieser Zähler nur, was der Stromkreis vom Haus bezieht, nicht was die Solaranlage darin produziert.",hint_returned_energy_disabled:"Sein Gerät hat auch einen Sensor für zurückgespeiste Energie ({entity}), der deaktiviert ist, und dieser Stromkreis hat in letzter Zeit Energie zurückgespeist (seine Leistung war unter 0). Wenn eine Solaranlage in diesen Stromkreis einspeist, sieht dieser Zähler nur, was der Stromkreis vom Haus bezieht, nicht was die Solaranlage darin produziert.",hint_daily_in_sum:"Diese Summe mischt Zähler, die jeden Tag wieder bei 0 beginnen, mit Zählern, die das nicht tun: {names}. Die Summe fällt dann einmal am Tag, und Home Assistant zählt die ganze Summe noch einmal. Verwende im Helfer stattdessen einen Zähler, der nicht zurückgesetzt wird (für eine Solaranlage ein Integral ihrer Leistung).",hint_power_available:"Sein Gerät hat einen Leistungssensor, der nicht gesetzt ist: {entity}.",hint_flow_available:"Sein Gerät hat einen Durchflusssensor, der nicht gesetzt ist: {entity}.",hint_set_power:"Leistungssensor setzen",hint_set_flow:"Durchflusssensor setzen",hint_open_helper:"Helfer-Einstellungen öffnen",hint_dismiss:"Ausblenden",hint_dismiss_title:"Diesen Hinweis dauerhaft ausblenden. «Ignorierte Vorschläge wieder zeigen» bringt ihn zurück.",hint_dismiss_event_title:"Diesen Hinweis nur für dieses Ereignis ausblenden. Ein neues wird wieder gezeigt.",hint_children_solar:"Vielleicht speist eine Solaranlage in diesen Stromkreis ein: Dann fehlt seinem Zähler, was die Solaranlage darin produziert, und die untergeordneten Geräte scheinen mehr zu verbrauchen.",hint_readme:"Mehr dazu im README",hint_show_sensor:"Sensor anzeigen",hint_minutes:"{count} min",hint_hours:"{count} h",hint_gross_off_down:"{meter} ging in der Stunde ab {time} am {date} um {drop} zurück.",hint_gross_off_down_power:"{meter} ging in der Stunde ab {time} am {date} um {drop} zurück; seine Brutto-Leistung ergab {power}.",hint_gross_off_less:"{meter} zählte in der Stunde ab {time} am {date} {change}, deutlich weniger, als seine Brutto-Leistung ergab ({power}).",hint_gross_off_more:"{meter} zählte in der Stunde ab {time} am {date} {change}, deutlich mehr, als seine Brutto-Leistung ergab ({power}).",hint_gross_off_counted:"{meter} zählte in der Stunde ab {time} am {date} {change}.",hint_gross_off_input:"Wahrscheinlich wurde der Zähler {input} zurückgesetzt oder ersetzt: Er fiel in dieser Stunde auf weniger als die Hälfte, und der Brutto-Zähler behält diese Stufe. Du kannst die Stufe in Entwicklerwerkzeuge → Statistiken aus der Statistik nehmen (siehe README).",hint_gross_off_input_net:"Wahrscheinlich wurde der Zähler {input} zurückgesetzt oder ersetzt: Er fiel in dieser Stunde auf weniger als die Hälfte, und der Brutto-Zähler behält diese Stufe. Ein Zähler, der in beide Richtungen zählt, geht zwar auch zurück, während der Kreis einspeist, aber selten so weit. Du kannst die Stufe in Entwicklerwerkzeuge → Statistiken aus der Statistik nehmen (siehe README).",hint_gross_off_solar_term:"Sein Helfer für die Energie der Solaranlage zählte in dieser Stunde deutlich weniger als die Solaranlage selbst: Ihre Leistung hatte keinen Wert (unbekannt oder länger als 10 Minuten nicht verfügbar), oder Home Assistant lief nicht. Diese Solarenergie fehlt im Brutto-Zähler; zu beheben gibt es nichts.",hint_gross_off_sign:"Der Zähler zählt mit Energiezählern und stimmt darum wahrscheinlich; abweichend ist seine Brutto-Leistung. Entweder ist ihr Vorzeichen falsch, oder der Zähler stand eine Weile still und holte dann auf: Eine solche einmalige Stufe verschwindet nach 7 Tagen von selbst aus dem Hinweis. Zeigt die Brutto-Leistung das falsche Vorzeichen, setze den Leistungssensor des Geräts auf «Keiner»: Der Zähler zählt weiter, nur sein aktueller Wert fällt weg. Nach dem Speichern verschwindet der Hinweis.",hint_gross_off_sign_power:"Dieser Brutto-Zähler zählt seine Brutto-Leistung, und diese Leistung ging unter 0. Hat die Leistung des Kreises das falsche Vorzeichen, zählt auch der Zähler falsch: Richte den Brutto-Zähler neu ein, mit umgekehrter Leistung des Kreises. Speist eine Batterie oder etwas anderes in den Kreis ein, gibt es keine Lösung: Das kann ein Brutto-Zähler nicht zählen.",hint_gross_off_below_zero:"Ein Brutto-Verbrauchszähler darf nicht unter 0 gehen. Entweder speist ausser der Solaranlage noch etwas in den Kreis ein (eine Batterie, ein zweiter Wechselrichter), oder seine Eingänge sind vertauscht (Bezug und Rücklieferung vertauscht, oder ein Netto-Zähler, der andersherum zählt). Richte den Brutto-Zähler mit der richtigen Art neu ein. Eine Batterie, die einspeist, kann ein Brutto-Zähler nicht zählen: Setze dann den eigenen Zähler des Kreises mit ⋮ → «Ersetzen durch …» wieder ein.",hint_gross_off_unclear:"Die Statistik zeigt nicht, warum.",hint_gross_unknown:"{meter} hatte ab {time} am {date} {length} lang keinen Wert.",hint_gross_unknown_power:"{meter} konnte ab {time} am {date} {length} lang nicht zählen.",hint_gross_unknown_input:"Auch {input} hatte in dieser Zeit keinen Wert, und der Brutto-Zähler braucht alle seine Sensoren. Prüfe diesen Sensor.",hint_gross_unknown_inputs:"Der Brutto-Zähler braucht alle seine Sensoren; prüfe die, aus denen er besteht.",hint_solar_term_short:"Am {date} zählte der Helfer {term} {term_energy} Energie dieser Solaranlage, deutlich weniger als die Solaranlage selbst ({source_energy}). Ihre Leistung hatte keinen Wert (unbekannt oder länger als 10 Minuten nicht verfügbar), oder Home Assistant lief nicht; den Brutto-Zählern, die den Helfer verwenden, fehlt diese Energie. Zu beheben gibt es nichts; kommt es oft vor, prüfe den Leistungssensor der Solaranlage.",hint_solar_term_high:"Am {date} zählte der Helfer {term} {term_energy} Energie dieser Solaranlage, deutlich mehr als die Solaranlage selbst ({source_energy}). Vielleicht behält ihre Leistung einen Wert, während nichts produziert wird (ein über Nacht hängender Wert), sie misst etwas anderes (die Gleichstrom- oder Batterieseite), oder der eigene Energiezähler der Solaranlage bucht einen Teil des Tages verspätet, über Mitternacht. Prüfe den Leistungssensor der Solaranlage.",solar_setup:"Solar speist hier ein…",solar_setup_title:"Solar speist in {name} ein",solar_setup_intro:"Die Solaranlage speist in diesen Stromkreis ein, und die Geräte daran verbrauchen ihre Energie, bevor sie den Zähler erreicht. Der Zähler zeigt darum weniger, als sie verbrauchen, oder wird sogar negativ. Die Einrichtung baut einen Brutto-Zähler: was die Geräte an diesem Stromkreis wirklich verbrauchen.",solar_setup_no_solar:"Die Einrichtung braucht eine Solar-Quelle im Energie-Dashboard. Füge zuerst eine hinzu und starte die Einrichtung dann noch einmal.",solar_setup_source:"Solaranlage",solar_setup_set_solar_power:"Leistungssensor der Solaranlage setzen",solar_setup_open_settings:"Einstellungen öffnen",solar_setup_preview:"Was angelegt wird",solar_setup_energy:"Ein Template-Helfer für die Brutto-Energie, {formula}:",solar_setup_offset:"Die {offset} kWh werden addiert, damit der Brutto-Zähler über 0 beginnt: Die Energie-Einstellungen von Home Assistant melden einen Zähler, dessen Zustand unter 0 ist. Sie ändern nichts daran, was er zählt.",solar_setup_power:"Ein Template-Helfer für die Brutto-Leistung, {formula}:",solar_setup_text:"Die Helfer werden sofort unter Einstellungen → Helfer angelegt. Sie sind normale Home-Assistant-Helfer und bleiben auch bestehen, wenn du die Änderung zurücknimmst oder Energy Flow Mapper entfernst. Der Brutto-Zähler nimmt danach in deinem Entwurf den Platz von {name} ein, mit seinen untergeordneten Geräten und seiner Gruppe, und mit dem Namen, den du {name} gegeben hast, falls vorhanden. Er bekommt die Brutto-Leistung als Leistungssensor. Speichere wie gewohnt.",solar_setup_text_no_power:"Die Helfer werden sofort unter Einstellungen → Helfer angelegt. Sie sind normale Home-Assistant-Helfer und bleiben auch bestehen, wenn du die Änderung zurücknimmst oder Energy Flow Mapper entfernst. Der Brutto-Zähler nimmt danach in deinem Entwurf den Platz von {name} ein, mit seinen untergeordneten Geräten und seiner Gruppe, und mit dem Namen, den du {name} gegeben hast, falls vorhanden. Speichere wie gewohnt.",solar_setup_button:"Einrichten",solar_setup_done:"Brutto-Zähler «{name}» angelegt; er nimmt im Entwurf den Platz von {old} ein.",solar_setup_created_only:"Brutto-Zähler «{name}» angelegt. Er konnte im Entwurf nicht den Platz von {old} einnehmen; setze ihn dort mit «Ersetzen durch …» ein.",solar_gross_name:"{name} Brutto",solar_gross_power_name:"{name} Brutto-Leistung",solar_setup_method:"Wie soll der Brutto-Zähler gebaut werden?",solar_method_em:"EM-Zähler: brutto = Bezug − Rückspeisung + Solar",solar_method_em_hint:"Für einen Zähler, der Bezug und Rückspeisung des Kreises getrennt zählt, wie ein Shelly Pro EM.",solar_method_plug:"Stecker oder Schalter: brutto = Energie − 2 × Rückspeisung + Solar",solar_method_plug_hint:"Für einen Shelly-Stecker oder -Schalter, dessen «Energie» beide Richtungen zählt.",solar_method_net:"Netto-Zähler: brutto = Zähler + Solar",solar_method_net_hint:"Für einen Zähler, der rückwärts zählt, während der Kreis einspeist.",solar_method_power:"Aus der Leistung: brutto = Integral von (Leistung des Kreises + Solar-Leistung)",solar_method_power_hint:"Stimmt für jedes Gerät, dessen Leistung des Kreises ein Vorzeichen hat; die Energie ist eine Schätzung aus der Leistung.",solar_method_suggested:"Vorschlag",reason_rule_shelly_em:"passt zu deinem Gerät ({device})",reason_rule_shelly_plug:"passt zu deinem Gerät ({device}): seine «Energie» zählt beide Richtungen",reason_rule_shelly_consumed:"passt zu deinem Gerät ({device}): «Verbrauchte Energie» zählt nur den Bezug",reason_rule_net_negative:"passt zu deinem Zähler: er ging in den letzten Tagen unter 0",reason_power_signed:"geprüft: seine Leistung ging in den letzten Tagen unter 0, sie hat also ein Vorzeichen",reason_unverified_against_rule:"nicht geprüft – das ist nicht die Regel deines Geräts oder nicht der Sensor für zurückgespeiste Energie, dem sie vertraut; nur wählen, wenn du weisst, dass dein Zähler so zählt",reason_unverified_may_reset:"nicht geprüft – dieser Zähler fängt nach einem Stromausfall vielleicht wieder bei 0 an",reason_unverified_net:"nicht geprüft – nur wählen, wenn dein Zähler beim Einspeisen rückwärts zählt; er ging in den letzten Tagen nie unter 0",reason_unverified_no_data:"nicht geprüft – ein Zähler davon hat in den letzten Tagen keine Statistik; gib unten an, ob er täglich wieder bei 0 anfängt",reason_unverified_power_unsigned:"nicht geprüft – der Kreis hat in den letzten Tagen nie eingespeist, darum ist unklar, ob seine Leistung ein Vorzeichen hat",reason_net_needs_signed_meter:"nicht angeboten – der Zähler zählt nur aufwärts (total increasing), Home Assistant würde also jedes Sinken als Zurücksetzen lesen",reason_no_returned_sensor:"nicht angeboten – sein Gerät hat keinen Sensor für zurückgespeiste Energie",reason_daily_input:"nicht angeboten – ein Zähler davon fängt täglich wieder bei 0 an",reason_unsupported_input:"nicht angeboten – ein Zähler davon hat keine lesbare Energieeinheit",reason_no_power:"nicht angeboten – es braucht einen Leistungssensor für den Kreis und einen für die Solaranlage",reason_unusable_power:"nicht angeboten – der Leistungssensor des Kreises ist deaktiviert oder hat keine lesbare Leistungseinheit",solar_setup_drawn:"Zähler für den Bezug des Kreises",solar_setup_returned:"Sensor für zurückgespeiste Energie",solar_setup_choose:"Wählen …",solar_setup_disabled_option:"{entity} (in Home Assistant deaktiviert)",solar_setup_disabled_sensor:"{entity} ist in Home Assistant deaktiviert. Die Einrichtung aktiviert ihn nicht für dich.",solar_setup_inputs:"Zähler und ihre Statistik",solar_setup_daily:"Fängt täglich (periodisch) wieder bei 0 an",solar_setup_lifetime:"Zählt immer weiter (fängt nie wieder bei 0 an)",solar_setup_daily_locked:"Fest: {evidence}.",solar_setup_daily_hint:"Aus der Statistik vorgewählt; ändere es, wenn du es besser weisst.",evidence_lifetime:"stieg in den letzten Tagen, ohne wieder bei 0 anzufangen",evidence_no_data:"keine Statistik in den letzten Tagen",solar_setup_power_title:"Leistung",solar_setup_circuit_power:"Kreis: {entity} ({from})",solar_setup_solar_power:"Solar: {entity} ({from})",solar_setup_circuit_none:"Kreis: kein Leistungssensor",solar_setup_solar_none:"Solar: kein Leistungssensor",solar_setup_from_draft:"aus deinem Entwurf",solar_setup_from_saved:"gespeichert",solar_setup_from_paired:"auf seinem Gerät gefunden",solar_setup_live:"Jetzt: Kreis {circuit} + Solar {solar} = {gross}",solar_setup_live_hint:"Prüfe, ob das zu dem passt, was gerade läuft: Während der Kreis einspeist, ist seine Leistung negativ.",solar_setup_invert:"Leistung des Kreises umkehren",solar_setup_invert_hint:"Für einen Leistungssensor, der positiv ist, während der Kreis einspeist.",solar_setup_power_history:"Die neue Brutto-Energie beginnt bei 0 und hat keine Vorgeschichte; sie ist eine Schätzung aus der Leistung.",solar_setup_counter_night:"{solar} hat keinen Leistungssensor, darum wird sein Zähler direkt verwendet. Nachts kann der Brutto-Zähler pausieren, und der Verbrauch der Nacht landet dann am Morgen; die Summen stimmen trotzdem.",solar_setup_hold:"Ist die Solaranlage «nicht verfügbar», wird ihre letzte Leistung bis zu 10 Minuten gehalten, danach zählt sie als 0. «Unbekannt» und ein nach einem Neustart wiederhergestellter Zustand zählen sofort als 0.",solar_setup_reuse:"Verwendet den vorhandenen Solar-Energie-Helfer {entity}.",solar_setup_role_solar_power:"Ein Template-Helfer für die Leistung der Solaranlage, 0, solange sie aus ist:",solar_setup_role_solar_energy:"Ein Integral-Helfer für die Energie der Solaranlage, aus dieser Leistung:",solar_setup_role_energy_power:"Ein Integral-Helfer für die Brutto-Energie, aus der Brutto-Leistung:",solar_term_power_name:"{name} (0, wenn aus)",solar_setup_retry:"Erneut versuchen",solar_setup_check_again:"Erneut prüfen",solar_setup_why_solar:"Wähle eine Solaranlage.",solar_setup_why_checking:"Wird noch geprüft …",solar_setup_why_failed:"Die Prüfung ist fehlgeschlagen; versuche es erneut.",solar_setup_why_method:"Wähle, wie der Brutto-Zähler gebaut wird.",solar_setup_why_blocked:"Löse zuerst das Problem oben.",solar_setup_why_names:"Gib jedem Helfer einen Namen.",solar_setup_conflict:"Deine Energie-Einstellungen haben sich inzwischen geändert. Die Prüfung lief darauf noch einmal: Schau sie an und richte dann erneut ein.",error_solar_needs_power:"{entity_id} hat keinen Leistungssensor, und sein Zähler fängt vielleicht wieder bei 0 an. Diese Solaranlage braucht einen Leistungssensor.",error_solar_needs_data:"{entity_id} hat keinen Leistungssensor, und seine Statistik zeigt noch nicht, dass sein Zähler nie wieder bei 0 anfängt (er muss an zwei Tagen steigen). Setze den Leistungssensor der Solaranlage, oder warte ein, zwei Tage.",error_no_safe_method:"Keine Art passt zu {entity_id}: Es braucht einen Sensor für zurückgespeiste Energie auf seinem Gerät, einen Zähler, der beim Einspeisen rückwärts zählt, oder Leistungssensoren für den Kreis und die Solaranlage.",error_not_offered:"{entity_id} wird hier nicht (mehr) angeboten. Die Prüfung lief noch einmal.",error_choose_returned:"Wähle oben den Sensor für zurückgespeiste Energie.",error_input_disabled:"{entity_id} ist in Home Assistant deaktiviert. Aktiviere ihn zuerst in seinen Einstellungen; die Einrichtung aktiviert ihn nicht für dich.",error_values_changed:"Die Werte von {entity_id} haben sich inzwischen geändert, der Startwert stimmt darum nicht mehr. Die Prüfung lief noch einmal: Schau sie an und richte dann erneut ein.",reason_gross_power_needs_signed:"Ohne Live-Leistung: die Leistung des Kreises war in den letzten Tagen nie negativ, darum ist ihr Vorzeichen unklar",solar_setup_method_gone:"Der gewählte Weg ist nicht mehr möglich – wähle oben einen anderen.",solar_setup_power_refused_used:"{entity}, der Leistungssensor von {owner} in deinem Entwurf, wird schon anderswo im Energie-Dashboard verwendet oder ist ein Zähler dieser Einrichtung; die Einrichtung kann ihn darum nicht verwenden.",solar_setup_power_refused_not_power:"{entity}, der Leistungssensor von {owner} in deinem Entwurf, ist kein Leistungssensor (er braucht die Geräteklasse Leistung und eine Einheit wie W oder kW); die Einrichtung kann ihn darum nicht verwenden.",solar_setup_power_refused_ours:"{entity}, der Leistungssensor von {owner} in deinem Entwurf, ist eine Brutto-Leistung, die diese Einrichtung angelegt hat; sie würde die Solaranlage doppelt zählen.",solar_setup_set_circuit_power:"Leistungssensor von {name} setzen",solar_setup_why_power:"Wähle zuerst einen anderen Leistungssensor.",solar_setup_missing_power:"{name} hat keinen Leistungssensor.",evidence_unchecked:"nicht geprüft – die Statistik konnte nicht gelesen werden",solar_setup_daily_question:"{name}: Fängt er täglich wieder bei 0 an?",solar_term_energy_name:"{name} Energie",solar_setup_power_not_kept:"Die bisherige Leistung von {device} wird nicht übernommen, weil sie netto ist. Eine Live-Leistung lässt sich später nicht nachrüsten; willst du eine, richte das erst ein, wenn der Kreis einmal eingespeist hat.",solar_setup_unusable_power:"{entity}, der Leistungssensor von {name}, ist deaktiviert oder hat keine lesbare Leistungseinheit.",solar_block_free:"{solar}: Wo speist sie ein?",solar_block_free_hint:"Zieh sie auf den Stromkreis, in den sie einspeist, oder auf Zuhause, wenn sie am Hausanschluss einspeist.",solar_block_strip:"Eine Solaranlage ist noch nicht platziert",solar_block_placed_title:"Zum Verschieben auf einen anderen Stromkreis ziehen, anklicken für mehr.",solar_block_placed:"{solar} ist bei {device} platziert.",solar_block_removed:"{solar} ist nicht mehr platziert.",solar_place_text:"{solar} speist in {device} ein. Das zeigt nur das Diagramm; die Energie-Einstellungen ändern sich dadurch nicht.",solar_place_move:"Zum Verschieben den Solar-Block auf einen anderen Stromkreis ziehen.",solar_place_replace_hint:"Der Zähler von {device} zählt die Solaranlage mit. Zurück zum echten Zähler geht es mit «Ersetzen durch …».",solar_place_remove:"Platzierung entfernen",solar_setup_place_only:"Mein Zähler zählt die Solaranlage schon: nur hier platzieren",solar_setup_intro_inner:"{solar} ist bei {place} platziert, unterhalb von {name}, und bleibt dort. Hier wird {name} eingerichtet: Dieser Zähler misst mehr als nur jenen Stromkreis, aber die Solaranlage fehlt ihm ebenfalls.",solar_above_title:"Zähler oberhalb dieses Stromkreises",solar_above_intro:"Diese Zähler messen {name} und noch mehr. Was von {solar} direkt in {name} verbraucht wird, kommt nie bei ihnen vorbei. Darum zeigen sie zu wenig, ausser sie zählen es auf anderem Weg mit. Jeder angehakte Zähler wird im selben Schritt ebenfalls durch einen Brutto-Zähler ersetzt.",solar_above_live:"Jetzt {now} → neu {then}.",solar_above_used:"Die Geräte darunter verbrauchen {used}.",solar_above_used_part:"Die Geräte darunter verbrauchen mindestens {used} (nicht alle haben einen Wert).",solar_above_why_fed_in:"Sicher: In den letzten 3 Tagen war seine Leistung bei Sonne stundenlang unter 0. Er zählt die Solaranlage also nicht mit.",solar_above_why_children:"Sicher: Im Vergleich mit den Geräten darunter fehlt ihm in den letzten 3 Tagen bei Sonne jeweils genau die Solaranlage.",solar_above_why_counts:"Wahrscheinlich richtig so: In den letzten 3 Tagen zeigt er mit und ohne Sonne, was die Geräte darunter verbrauchen. Er scheint die Solaranlage also schon mitzuzählen. Gleich sieht es aus, wenn etwas, das nicht in deinem Baum ist (z. B. eine Ladestation), den Solarüberschuss verbraucht; dann hake ihn an.",solar_above_why_device:"Sicher vom Gerät her: Er zählt nur, was durch ihn fliesst, und das tut der direkt verbrauchte Solarstrom nicht.",solar_above_why_gross:"Sicher: Er ist ein Brutto-Zähler für eine andere Solaranlage und enthält diese hier nicht.",solar_above_why_mismatch:"Nicht sicher: Seine Werte passen nicht zu den Geräten darunter, weder mit noch ohne Solaranlage. Vielleicht speist eine Batterie oder eine weitere, noch nicht platzierte Solaranlage ein, ein Gerät ist am falschen Ort eingeordnet, oder sein Leistungssensor ist verkehrt herum. Im letzten Fall richte {name} einzeln ein (⋮ → «Solar speist hier ein…»): Dort gibt es einen Schalter dafür.",solar_above_why_dark:"Noch nicht sicher: In den letzten 3 Tagen gab es zu wenig Sonne, um zu sehen, ob er die Solaranlage schon mitzählt. Schau nach zwei sonnigen Tagen nochmals, oder entscheide mit den Punkten unten.",solar_above_why_unknown:"Nicht sicher: Die letzten 3 Tage zeigen nicht, ob er die Solaranlage schon mitzählt, zum Beispiel weil Leistungswerte fehlen. Schau dir die Punkte unten an und entscheide dann.",solar_above_sign:"Nicht vorausgewählt, weil eines offen ist: Dieser Zähler hat bisher nie eingespeist. Produziert die Solaranlage mehr, als verbraucht wird, muss seine Leistung unter 0 gehen. Die meisten Zähler können das: Dann hake ihn an. Einige zeigen nur, wie viel fliesst, aber nicht in welche Richtung; der neue Wert wäre dann viel zu hoch.",solar_above_creates:"Für jeden angehakten Zähler werden auch die Helfer «… Brutto» und «… Brutto-Leistung» angelegt.",solar_above_also:"{name} fehlt auch {solars}. Richte das danach bei dem Stromkreis ein, in den sie einspeist; {name} erscheint dort wieder in dieser Liste.",solar_above_method:"So wird gerechnet",solar_above_blocked:"{name} wird hier ausgelassen, der Rest lässt sich einrichten. Sobald das gelöst ist, richte den Zähler bei {name} selbst ein (⋮ → «Solar speist hier ein…»).",solar_above_off:"Bleibt, wie er ist. Zählt er {solar} nicht mit, bleibt der nicht erfasste Verbrauch unter {name} bei Sonne zu tief oder geht unter 0. Du kannst das später bei {name} selbst nachholen (⋮ → «Solar speist hier ein…»).",solar_above_history:"Ein aus der Leistung gerechneter Brutto-Zähler beginnt bei 0 und hat keine Vorgeschichte. Der alte Zähler behält seine Vorgeschichte in Home Assistant.",solar_above_check:"Worauf du achten solltest",solar_above_check_value:"Der neue Wert sollte dem entsprechen, was die Geräte darunter verbrauchen, oder etwas mehr. Ist er deutlich tiefer oder etwa doppelt so hoch, hake den Zähler nicht an.",solar_above_check_sun:"Vergleiche, während {solar} produziert: Ohne Sonne sind beide Werte gleich und man sieht nichts.",solar_above_check_counts:"Unsicher, ob ein Zähler die Solaranlage schon mitzählt? Öffne den Verlauf seiner Leistung an einem sonnigen Tag. Fällt sie, sobald die Sonne kommt, oder geht sie unter 0, zählt er sie nicht mit: anhaken. Bleibt sie bei dem, was die Geräte verbrauchen: nicht anhaken.",solar_above_check_saved:"Schau nach dem Speichern um die Mittagszeit auf den nicht erfassten Verbrauch: Ein kleiner Wert ist normal, deutlich unter 0 nicht.",solar_above_check_keep:"Lass die ursprünglichen Zähler und ihre Sensoren in Home Assistant bestehen: Die Brutto-Zähler lesen sie.",solar_setup_done_above:"Brutto-Zähler angelegt; sie nehmen im Entwurf die Plätze von {names} ein. Prüfen und speichern.",hint_solar_above:"{solar} speist bei {device} ein, unterhalb dieses Zählers, aber dieser Zähler zählt sie nicht mit. Bei Sonne zeigt er zu wenig, und der nicht erfasste Verbrauch darunter ist zu tief oder geht unter 0. Ersetze ihn ebenfalls durch einen Brutto-Zähler; die Solaranlage bleibt bei {device}.",hint_solar_above_unclear:"{solar} speist bei {device} ein, unterhalb dieses Zählers, und es ist nicht klar, ob dieser Zähler sie mitzählt. Schau dir seine Leistung an einem sonnigen Tag an: Fällt sie, sobald die Sonne kommt, oder geht sie unter 0, ersetze ihn ebenfalls durch einen Brutto-Zähler. Zeigt er, was die Geräte wirklich verbrauchen, ist alles gut: Blende diesen Hinweis aus.",hint_solar_above_mismatch:"{solar} speist bei {device} ein, unterhalb dieses Zählers, aber seine Werte passen nicht zu den Geräten darunter, weder mit noch ohne Solaranlage. Vielleicht ist sein Leistungssensor verkehrt herum, eine Batterie oder eine weitere, noch nicht platzierte Solaranlage speist ein, oder ein Gerät ist am falschen Ort eingeordnet. Prüfe das zuerst. Ersetze ihn dann ebenfalls durch einen Brutto-Zähler, oder blende diesen Hinweis aus, wenn der Zähler stimmt.",hint_solar_above_also:"Dasselbe gilt für: {solars}.",hint_solar_above_setup:"Brutto-Zähler einrichten…",solar_gross_more_name:"{name} + {solar}",solar_gross_more_power_name:"{name}, Leistung",solar_above_blocked_returned:"{name} braucht einen Sensor für die zurückgespeiste Energie, und es gibt keinen oder mehr als einen, der sicher passt: Er muss in der Einrichtung von {name} selbst gewählt werden (⋮ → «Solar speist hier ein…»).",solar_above_blocked_power:"{entity}, der Leistungssensor von {name} in deinem Entwurf, lässt sich nicht zum Rechnen verwenden. Wähle für {name} einen anderen.",hint_solar_here:"{solar} ist hier platziert, als würde dieser Zähler sie mitzählen. Seine Leistung zeigt aber, dass er es nicht tut: Bei Sonne ist sie um die Produktion der Solaranlage tiefer. Richte einen Brutto-Zähler ein, oder ziehe den Solar-Block dorthin, wo sie wirklich einspeist.",hint_solar_elsewhere:"{solar} ist bei {device} platziert, aber dieser Zähler zählt sie noch mit, also doppelt. Ersetze diesen Zähler durch den echten.",solar_block_pick:"Stromkreis wählen…",solar_block_move:"In einen anderen Stromkreis verschieben…",solar_pick_title:"Wo speist {solar} ein?",solar_pick_hint:"Wähle den Stromkreis, in den die Solaranlage einspeist.",solar_pick_none:"Noch kein Stromkreis passt für {solar}. Lege den Stromkreis, in den sie einspeist, zuerst als Gerät an.",solar_howto_title:"Speist eine Solaranlage in einen Stromkreis ein?",solar_howto_text:"Damit du zeigen kannst, wo sie einspeist, lege sie zuerst als Quelle an: oben «Solar-Ertrag», wie Home Assistant es kennt. Danach erscheint hier ihr Block, den du auf ihren Stromkreis ziehst.",solar_howto_button:"Solar-Ertrag anlegen",solar_place_home:"Am Hausanschluss (in keinem Stromkreis)",solar_block_at_home:"{solar} speist am Hausanschluss ein.",solar_source_at_home:"Speist am Hausanschluss ein.",solar_source_in:"Speist in {device} ein.",battery_direction_hint:"Diese Batterie wird je Richtung gemessen. Ändere sie in den Energie-Einstellungen von Home Assistant.",rest_create:"Als Gerät erfassen",rest_create_here:"Als Gerät erstellen",rest_menu_title:"Nicht erfasster Verbrauch von {parent}",rest_suffix:"nicht erfasst",rest_power_suffix:"Leistung",rest_title:"Nicht erfasster Verbrauch als Gerät",rest_text:"«{name}» wird ein Gerät unter {parent} und zählt, was die Geräte darunter nicht erfassen: {parent} minus {children}.",rest_text_home:"«{name}» wird ein Gerät auf oberster Ebene und zählt, was kein Gerät erfasst: der Hausverbrauch minus {children}.",rest_power_yes:"Die Leistung wird auch berechnet, als «{helper}».",rest_power_no:"Ohne Leistung: Dafür brauchen {parent} und jedes Gerät darunter einen Leistungssensor.",rest_power_no_home:"Ohne Leistung: Dafür braucht es einen Hauszähler mit Leistungssensor und einen Leistungssensor bei jedem Gerät auf oberster Ebene.",rest_follows:"Die Helfer werden sofort angelegt und folgen den Energie-Einstellungen von selbst. Das Gerät kommt in deinen Entwurf; Speichern nimmt es ins Energie-Dashboard auf.",rest_check_unknown:"Nicht geprüft: Ob ein Gerät darunter täglich wieder bei 0 beginnt, liess sich nicht prüfen (der Recorder hat nicht geantwortet). Beim Erstellen wird es nochmals geprüft.",rest_missing_now:"Gerade ohne Wert: {names}. Der Verbrauch davon zählt als nicht erfasst, bis wieder ein Wert da ist; sonst ändert sich nichts.",rest_reason_no_parent:"Dieses Gerät ist nicht mehr im Entwurf.",rest_reason_no_children:"Darunter ist nichts eingeordnet, daher gibt es keinen nicht erfassten Verbrauch.",rest_reason_no_home:"Ohne Hauszähler oder Netzbezug ist der Hausverbrauch nicht bekannt.",rest_reason_external:"Eine externe Statistik ist beteiligt, die ein Helfer nicht lesen kann.",rest_reason_daily:"Ein Zähler, den es zählen würde, setzt sich täglich zurück: {meters}. Daher lässt sich der nicht erfasste Verbrauch nicht zuverlässig zählen. Nutze dort einen Zähler, der weiterzählt, etwa den Gesamtzähler. Gibt es keinen, lege dafür einen Helfer «Verbrauchszähler» mit «Kein Zyklus» an.",rest_reason_exists:"Es hat bereits ein Gerät für seinen nicht erfassten Verbrauch.",rest_created:"«{name}» erstellt und zum Entwurf hinzugefügt.",rest_add_power:"Leistung hinzufügen",rest_power_added:"Leistungssensor «{name}» erstellt und zum Entwurf hinzugefügt.",rest_mark:"Nicht erfasster Verbrauch von {parent}, von Energy Flow Mapper aktuell gehalten",rest_auto_removed:"«{name}» wird nicht mehr gebraucht: Es wird entfernt und seine Helfer werden gelöscht.",rest_auto_power_removed:"«{name}» kann seine Leistung nicht mehr berechnen, weil {parent} oder ein Gerät darunter keinen Leistungssensor hat: Sein Leistungssensor wird entfernt und der Leistungs-Helfer gelöscht.",rest_auto_power_removed_home:"«{name}» kann seine Leistung nicht mehr berechnen, weil es dafür einen Hauszähler mit Leistungssensor und einen Leistungssensor bei jedem Gerät auf oberster Ebene braucht: Sein Leistungssensor wird entfernt und der Leistungs-Helfer gelöscht.",rest_problem_power:"«{name}» kann seine Leistung nicht mehr berechnen, weil {parent} oder ein Gerät darunter keinen Leistungssensor hat. Das nächste Speichern im Panel entfernt seinen Leistungssensor und löscht den Leistungs-Helfer.",rest_problem_power_home:"«{name}» kann seine Leistung nicht mehr berechnen, weil es dafür einen Hauszähler mit Leistungssensor und einen Leistungssensor bei jedem Gerät auf oberster Ebene braucht. Das nächste Speichern im Panel entfernt seinen Leistungssensor und löscht den Leistungs-Helfer.",rest_problem_not_counting:"{parent} hat schon ein anderes Gerät für seinen nicht erfassten Verbrauch, daher zählt «{name}» nichts. Entferne eines davon.",rest_problem_pending:"«{name}» wartet auf den Wert eines Zählers, ohne den es nicht rechnen kann, bevor es wieder zählt.",rest_problem_no_parent:"Das Gerät, zu dem «{name}» gehört, ist nicht mehr in den Energie-Einstellungen, daher zählt es nichts. Entferne es.",rest_problem_no_children:"Unter {parent} ist nichts mehr eingeordnet, daher zählt «{name}» nichts. Entferne es.",rest_problem_no_home:"Ohne Hauszähler oder Netzbezug ist der Hausverbrauch nicht bekannt, daher zählt «{name}» nichts.",rest_problem_external:"«{name}» zählt nichts: Eine externe Statistik ist beteiligt, die ein Helfer nicht lesen kann. Entferne es, oder nutze einen Sensor statt der externen Statistik.",rest_problem_daily:"«{name}» zählt nichts: Ein Zähler, den es nutzt ({parent}, ein Gerät darunter oder eine Quelle), setzt sich täglich zurück. Entferne es, oder nutze einen Zähler, der weiterzählt.",rest_problem_daily_meters:"«{name}» zählt nichts, denn ein Zähler, den es nutzt, setzt sich täglich zurück: {meters}. Nutze dort einen Zähler, der weiterzählt, oder entferne «{name}».",rest_problem_unknown:"«{name}» kann gerade nicht zählen.",rest_problem_id_taken:"«{name}» lässt sich nicht neu erstellen: Eine andere Entität hat jetzt seine Entitäts-ID. Benenne diese Entität um, oder entferne dieses Gerät.",rest_removed_outside:"«{name}» ist nicht mehr in den Energie-Einstellungen. Seine Helfer löschen?",rest_power_unused:"«{power}» ist nicht mehr der Leistungssensor von «{name}» und zählt daher nichts. Setze ihn wieder als Leistungssensor, oder Helfer löschen?",rest_delete_helpers:"Helfer löschen",rest_delete_power_helper:"Leistungs-Helfer löschen",rest_helpers_deleted:"Die Helfer von «{name}» sind gelöscht.",rest_power_helper_deleted:"Der Leistungs-Helfer von «{name}» ist gelöscht.",rest_sync_failed:"«{name}» konnte nicht nachgeführt werden: Seine Helfer passen womöglich nicht zu den Energie-Einstellungen, bis ein neuer Versuch klappt.",rest_sync_failed_many:"{count} Restgeräte konnten nicht nachgeführt werden: Ihre Helfer passen womöglich nicht zu den Energie-Einstellungen, bis ein neuer Versuch klappt.",rest_retry:"Erneut versuchen",rest_sync_done:"Restgeräte nachgeführt.",error_rest_no_parent:"Dieses Gerät ist nicht in den gespeicherten Energieeinstellungen, daher gibt es keinen nicht erfassten Verbrauch.",error_rest_no_children:"Unter diesem Gerät ist nichts eingeordnet, daher gibt es keinen nicht erfassten Verbrauch.",error_rest_no_home:"In den Energieeinstellungen gibt es weder einen Hauszähler noch eine Netz- oder Solarquelle, aus der sich der Hausverbrauch berechnen lässt.",error_rest_external:"Eine Eingangsgrösse ist eine externe Statistik, die ein Helfer nicht lesen kann. Der nicht erfasste Verbrauch lässt sich nicht berechnen.",error_rest_daily:"Ein beteiligter Zähler setzt sich täglich zurück: {meters}. Daher lässt sich der nicht erfasste Verbrauch nicht zuverlässig berechnen. Nutze dort einen Zähler, der weiterzählt, etwa den Gesamtzähler. Gibt es keinen, lege dafür einen Helfer «Verbrauchszähler» mit «Kein Zyklus» an.",error_rest_exists:"Dieses Gerät hat bereits ein Restgerät.",error_rest_inputs_unavailable:"Kein Wert von {meters}, weder jetzt noch von früher, daher fehlt ein Zählerstand zum Rechnen. Prüfe in Home Assistant, ob er verfügbar ist, und versuche es dann erneut.",error_rest_unknown:"Dies ist kein von Energy Flow Mapper erstelltes Restgerät in den gespeicherten Energieeinstellungen.",error_rest_power_exists:"Dieses Restgerät hat bereits einen Leistungssensor.",error_rest_no_power:"Das Gerät oder eines der darunterliegenden Geräte hat keinen Leistungssensor, daher lässt sich keine Leistung berechnen.",error_rest_name_empty:"Der Name darf nicht leer sein.",error_rest_not_removed:"Dieses Restgerät ist noch in den Energieeinstellungen, oder es wurde nicht von Energy Flow Mapper erstellt. Hier lassen sich nur die Helfer eines Restgeräts löschen, das aus den Energieeinstellungen entfernt wurde.",error_rest_power_in_use:"Dieser Leistungs-Helfer ist noch der Leistungssensor seines Restgeräts, oder er stammt nicht von Energy Flow Mapper. Hier lässt sich nur ein Leistungs-Helfer löschen, den sein Gerät nicht mehr nutzt."},en:zs,fr:{title:"Energy Flow Mapper",menu:"Menu",more:"Plus",reload:"Recharger",undo:"Annuler le dernier enregistrement",backups:"Sauvegardes",loading:"Chargement …",load_failed:"Les réglages d’énergie n’ont pas pu être chargés.",sources_hint:"Glisse un capteur libre sur une source ou touche une source. Les prix se modifient dans les réglages d’énergie.",open_energy_settings:"Réglages d’énergie",role_import:"Consommation réseau",role_export:"Injection réseau",role_production:"Production solaire",role_discharge:"Décharge batterie",role_charge:"Charge batterie",role_from_grid:"Charge de la batterie depuis le réseau",role_from_solar:"Charge de la batterie depuis le solaire",role_to_home:"Décharge de la batterie vers la maison",role_to_grid:"Décharge de la batterie vers le réseau",role_gas:"Gaz",role_water:"Eau",role_home:"Compteur de la maison",diagram:"Flux d’énergie",zoom_hint:"Zoome avec la molette ou deux doigts, glisse sur une zone vide pour déplacer.",zoom_in:"Agrandir",zoom_out:"Réduire",fit:"Ajuster",orientation_label:"Orientation",orientation_horizontal:"Horizontale",orientation_vertical:"Verticale",role_battery:"Batterie",home_measured:"{power} mesurés",home_stale:"{name} : données pas assez récentes",home_calculated:"{power} calculés",period_label:"Période",period_now:"Maintenant",period_today:"Aujourd’hui",period_week:"7 jours",period_month:"30 jours",energy_loading:"Chargement de la consommation …",detail_energy:"Énergie sur la période",devices_hint:"Glisse un appareil sur un autre pour l’y inclure, ou utilise le menu ⋮.",home:"Maison",untracked:"Consommation non suivie",untracked_without_one:"sans {name}",untracked_without_many:"sans {count} appareils",untracked_missing_title:"Sans valeur : {names}",free_sensors:"Capteurs libres",free_collapse:"Replier les capteurs libres",free_expand:"Afficher les capteurs libres",free_sensors_hint:"Compteurs d’énergie qui ne sont pas encore dans le tableau de bord énergie.",free_contained:"Contenus dans des compteurs",free_contained_hint:"Ces capteurs font déjà partie d’un compteur de tes réglages énergie. Vérifie-le avant d’en ajouter un aussi.",free_contained_in:"Fait partie de {meter}",search:"Rechercher",no_candidates:"Aucun capteur d’énergie libre.",add:"Ajouter",add_title:"Ajouter {name} sous …",with_power:"Capteur de puissance : {entity}",actions:"Actions pour {name}",move:"Déplacer vers …",move_title:"Déplacer {name} vers …",top_level:"Niveau supérieur (Maison)",no_targets:"Il n’y a pas d’autre place pour cet appareil.",rename:"Renommer …",rename_title:"Renommer {name}",replace_with:"Remplacer par …",replace_title:"Remplacer {name} par …",replace_hint:"Reprend la place, les appareils enfant, le groupe et le nom que tu as choisi.",replace_none:"Aucun capteur libre",name_label:"Nom",name_hint:"Laisse vide pour utiliser le nom de l’entité.",remove:"Retirer du tableau de bord énergie",use_as_home_meter:"Utiliser comme compteur de la maison",remove_hint:"Ses appareils enfant remontent d’un niveau.",cancel:"Annuler",ok:"OK",close:"Fermer",news_title:"Nouveau dans {version} :",news_text:"La consommation non suivie compte aussi quand un appareil est indisponible.",news_details:"Détails",details:"Détails",select_hint:"Sélectionne un appareil pour voir ses détails.",detail_statistic:"Statistique",detail_power_sensor:"Capteur de puissance",detail_device:"Appareil",detail_area:"Pièce",detail_power:"Puissance actuelle",detail_untracked:"Non suivi par ses appareils enfant",detail_issues:"Problèmes",none:"–",change_one:"1 modification",change_other:"{count} modifications",discard:"Abandonner",save:"Enregistrer",confirm_title:"Enregistrer les modifications ?",confirm_errors:"Corrige d’abord ces problèmes :",confirm_kept:"Ces problèmes étaient déjà dans vos paramètres d’énergie. Ils restent tels quels et n’empêchent pas l’enregistrement :",confirm_kept_rejected:"Ces problèmes étaient déjà dans vos paramètres d’énergie :",confirm_warnings:"À noter :",checking:"Vérification …",saving:"Enregistrement …",saved:"Enregistré. Une sauvegarde des réglages précédents a été créée.",nothing_to_save:"Rien n’a changé.",diff_added:"{name} ajouté",diff_added_under:"{name} ajouté sous {to}",diff_removed:"{name} retiré",diff_moved:"{name} déplacé sous {to}",diff_moved_top:"{name} déplacé au niveau supérieur",diff_renamed:"{name} renommé en « {to} »",diff_renamed_reset:"{name} utilise à nouveau le nom de l’entité",diff_rate:"Capteur de puissance de {name} modifié",issue_cycle:"Fait partie d’une boucle d’appareils",issue_self_parent:"Inclus en lui-même",issue_duplicate:"Présent plusieurs fois",issue_missing_parent:"Son appareil en amont n’est pas dans le tableau de bord énergie",issue_source_and_device:"Utilisé aussi comme source",issue_statistic_missing:"Statistique introuvable",issue_not_energy_unit:"L’unité {unit} n’est pas une unité d’énergie",issue_children_exceed_parent:"Ses appareils enfant consomment plus que lui",issue_devices_exceed_home:"Les appareils consomment plus que la maison",issue_counted_twice:"Aussi compté dans le compteur d’un autre appareil, sans être placé en dessous",issue_counted_twice_in:"Déjà compté dans {meter}, sans être placé en dessous",ha_reports:"Signalé par Home Assistant",coverage_toggle:"Couverture",types_toggle:"Marquer les entrées",type_sensor:"Capteur",type_helper:"Entrée",type_helper_kind:"Entrée : {kind}",type_integral:"intégrale",type_group:"groupe",type_template:"modèle",type_utility_meter:"compteur de consommation",type_external:"Statistique externe",detail_type:"Type",coverage_percent:"{percent} % couvert par les appareils",coverage_over:"plus de 100 % couvert par les appareils",coverage_below_one:"< 1 % couvert par les appareils",suggestion_text:"Suggestion : inclus dans {parent}",suggestion_apply:"Appliquer",suggestion_ignore:"Ignorer",suggestion_apply_all:"Appliquer toutes les suggestions",suggestion_show_ignored:"Afficher à nouveau les suggestions ignorées",export_image:"Enregistrer en image",export_title:"Enregistrer le diagramme en image",export_hide_names:"Masquer les noms",export_hide_hint:"Les appareils deviennent Appareil 1, 2, … ; les pièces et noms de capteurs sont omis.",export_save:"Enregistrer",export_device:"Appareil {n}",export_footer:"Energy Flow Mapper · {tab} · {period} · {time}",export_draft:"Brouillon, non enregistré",export_failed:"L'image n'a pas pu être créée.",backups_title:"Sauvegardes",backups_empty:"Aucune sauvegarde pour l’instant. Une sauvegarde est créée avant chaque enregistrement.",backup_by:"par {user}",restore:"Restaurer",restore_confirm:"Restaurer la sauvegarde du {date} ? Les réglages actuels sont sauvegardés d’abord.",undo_confirm:"Restaurer les réglages d’avant le dernier enregistrement ({date}) ? Les réglages actuels sont sauvegardés d’abord.",draft_lost:"Tes modifications non enregistrées seront perdues.",restored:"Sauvegarde restaurée.",summary_added:"{count} ajouté(s)",summary_removed:"{count} retiré(s)",summary_moved:"{count} déplacé(s)",summary_renamed:"{count} renommé(s)",summary_rate:"{count} avec nouveau capteur de puissance ou de débit",summary_restored:"Sauvegarde restaurée",error_conflict:"Les réglages d’énergie ou les groupes ont été modifiés ailleurs entre-temps. Ils ont été rechargés ; vérifie tes modifications et enregistre à nouveau.",error_not_loaded:"Energy Flow Mapper n’est pas chargé.",error_unsupported_energy_api:"Les réglages d’énergie de cette version de Home Assistant ne sont pas pris en charge. L’éditeur est désactivé pour protéger tes réglages.",assign_title:"Attribuer : {role}",assign_hint:"Choisis un compteur d’énergie libre.",battery_title:"Batterie : compteur de charge",battery_hint:"{name} mesure la décharge. Choisis le compteur qui mesure la charge.",source_assign:"Attribuer un capteur …",source_replace:"Remplacer le capteur …",source_remove:"Retirer comme source",power_only:"Puissance seulement",power_only_hint:"Ces capteurs de puissance n’ont pas de compteur d’énergie. « Créer un compteur » ajoute tout de suite une entrée d’aide intégrale ; elle reste même sans Energy Flow Mapper.",create_meter:"Créer un compteur",create_meter_title:"Créer un compteur d’énergie pour {name} ?",create_meter_text:"L’entrée d’aide « {helper} » est créée tout de suite sous Paramètres → Entrées. C’est une entrée normale de Home Assistant qui reste même si tu retires Energy Flow Mapper. Son compteur est ensuite ajouté à ton brouillon.",creating:"Création …",meter_created:"Compteur « {name} » créé et ajouté au brouillon.",energy_suffix:"Énergie",external_statistic:"Statistique externe",created_by:"Créé par Energy Flow Mapper",detail_helper:"Entrée d’aide",diff_source_added:"{name} attribué comme {role}",diff_source_removed:"{name} retiré comme {role}",summary_source_added:"{count} attribué(s) comme source",summary_source_removed:"{count} retiré(s) comme source",diff_source_rate:"Capteur de puissance de {name} ({role}) modifié",diff_source_rate_flow:"Capteur de débit de {name} ({role}) modifié",summary_source_rate:"{count} source(s) avec nouveau capteur de puissance ou de débit",issue_duplicate_source:"Utilisé par plusieurs sources",error_unknown_source:"Ce capteur n’est pas une source du tableau de bord énergie.",error_invalid_power_config:"Ce capteur de puissance ne convient pas à cette source.",error_home_exists:"Il y a déjà un compteur de la maison.",error_home_not_supported:"Cette version de Home Assistant n’a pas de compteur de la maison ; il faut la 2026.11 ou plus récente.",error_not_a_power_candidate:"Ce capteur n’est pas un capteur de puissance ou de débit sans compteur.",error_integral_failed:"L’assistant du compteur n’a pas pu être créé.",confirm_rejected:"Home Assistant n’accepte pas ces réglages :",source_last_meter:"C’est le dernier compteur de ce raccordement au réseau. Le retirer retire le raccordement avec ses prix.",error_invalid_changes:"Le brouillon contient des erreurs et n’a pas été enregistré.",error_restore_invalid:"Cette sauvegarde ne peut pas être restaurée : avec les réglages d’énergie actuels, elle causerait des erreurs ({issues}). Rien n’a été modifié.",error_device_exists:"Cet appareil est déjà dans le tableau de bord énergie.",error_unknown_device:"Un appareil de ton brouillon n’est plus dans le tableau de bord énergie. Abandonne le brouillon et réessaie.",error_unknown_change:"Cette modification n’est pas prise en charge.",error_backup_not_found:"Cette sauvegarde n’existe plus.",error_rejected_by_home_assistant:"Home Assistant a refusé les réglages : {error}",backups_hint:"Conservées dans le dossier de configuration de Home Assistant, elles font donc partie de chaque sauvegarde de Home Assistant. Exporte un fichier pour en garder une copie ailleurs.",export_current:"Exporter les réglages actuels",import_file:"Importer depuis un fichier …",export:"Exporter",import_title:"Importer {file}",import:"Importer",import_unchanged:"Ce fichier contient tes réglages actuels. Il n’y a rien à importer.",import_invalid_file:"Ce fichier n’a pas pu être lu. Choisis un fichier exporté par Energy Flow Mapper.",imported:"Importé. Les réglages précédents ont été sauvegardés.",summary_imported:"Fichier importé",error_invalid_import:"Ce fichier n’est pas un export d’Energy Flow Mapper.",error_unknown:"Erreur : {message}",tabs_label:"Partie du tableau de bord énergie",tab_electricity:"Électricité",tab_gas:"Gaz",diagram_gas:"Compteurs de gaz",free_sensors_hint_gas:"Compteurs de gaz qui ne sont pas encore dans le tableau de bord énergie.",no_candidates_gas:"Aucun compteur de gaz libre.",assign_hint_gas:"Choisis un compteur de gaz libre.",tab_water:"Eau",diagram_water:"Flux d’eau",free_sensors_hint_water:"Compteurs d’eau qui ne sont pas encore dans le tableau de bord énergie.",no_candidates_water:"Aucun compteur d’eau libre.",assign_hint_water:"Choisis un compteur d’eau libre.",with_flow:"Capteur de débit : {entity}",detail_flow_sensor:"Capteur de débit",detail_flow:"Débit actuel",detail_volume:"Eau sur la période",issue_not_water_unit:"L’unité {unit} n’est pas une unité d’eau",diff_water:"Eau : {text}",diff_rate_water:"Capteur de débit de {name} modifié",undo_change:"Annuler la modification",undo_change_hint:"Annuler la dernière modification du brouillon (Ctrl+Z)",draft_restored:"Vos modifications non enregistrées ont été restaurées.",draft_outdated:"Vos modifications non enregistrées n'ont pas pu être restaurées, car les paramètres d'énergie ont été modifiés entre-temps.",blocked_one:"1 problème empêche l'enregistrement",blocked_other:"{count} problèmes empêchent l'enregistrement",blocked_hint:"Cliquez sur Enregistrer pour voir les problèmes.",show_block:"Afficher",change_undone:"Dernière modification annulée.",flow_only:"Débit uniquement",flow_only_hint:"Ces capteurs de débit n’ont pas de compteur d’eau. « Créer un compteur » ajoute tout de suite un assistant d’intégrale ; il reste même sans Energy Flow Mapper.",create_water_meter_title:"Créer un compteur d’eau pour {name} ?",create_water_meter_text:"L’assistant « {helper} » est créé tout de suite sous Paramètres → Entrées. Il additionne le débit en eau (L/min en litres, m³/h en m³) et s’affiche comme eau. C’est un assistant Home Assistant ordinaire qui reste même si tu retires Energy Flow Mapper. Son compteur est ensuite ajouté à ton brouillon.",water_suffix:"Eau",free_sensors_hint_gas_sources:"Compteurs de gaz qui ne sont pas encore dans le tableau de bord énergie. Les appareils au gaz existent à partir de Home Assistant 2026.12 ; avant, il n’y a que des compteurs de gaz.",diagram_gas_flow:"Flux de gaz",detail_volume_gas:"Gaz sur la période",issue_not_gas_unit:"L’unité {unit} n’est pas une unité de gaz",diff_gas:"Gaz : {text}",flow_only_hint_gas:"Ces capteurs de débit n’ont pas de compteur de gaz. « Créer un compteur » ajoute tout de suite un assistant d’intégrale ; il reste même sans Energy Flow Mapper.",create_gas_meter_title:"Créer un compteur de gaz pour {name} ?",create_gas_meter_text:"L’assistant « {helper} » est créé tout de suite sous Paramètres → Entrées. Il additionne le débit en gaz (m³/h en m³) et s’affiche comme gaz. C’est un assistant Home Assistant ordinaire qui reste même si tu retires Energy Flow Mapper. Son compteur est ensuite ajouté à ton brouillon.",gas_suffix:"Gaz",sum_rate_source_gas:"Pas de somme de débit : le débit d’une source de gaz ne peut pas être ajouté à une somme de débit.",error_gas_devices_not_supported:"Cette version de Home Assistant n’a pas d’appareils au gaz ; il faut la 2026.12 ou plus récente.",find_device:"Chercher un appareil",find_none:"Aucun résultat",find_count:"{index} sur {count}",find_next:"Suivant",card_empty:"Aucun appareil dans le tableau de bord énergie pour l’instant.",card_root_missing:"Cet appareil n’est plus dans le tableau de bord énergie. Choisis-en un autre dans les réglages de la carte.",card_root_group_missing:"Ce groupe n’existe plus. Choisis un autre départ dans les réglages de la carte.",card_root_all:"Toute la maison",card_root_group:"Groupe : {name}",card_root_group_in:"Groupe : {name} (dans {parent})",card_stale:"Échec de l’actualisation, affichage des dernières valeurs.",card_field_title:"Titre (vide : sans titre)",card_field_kind:"Afficher",card_field_root:"Départ",card_field_show_sources:"Afficher les sources",card_field_show_untracked:"Afficher la consommation non suivie",card_field_show_coverage:"Afficher la part couverte par les appareils",card_field_show_types:"Marquer les entrées et les statistiques externes",card_colors:"Couleurs",card_source_colors:"Couleurs des sources",card_color_devices:"Appareils",card_color_groups:"Groupes",card_color_background:"Fond des blocs",card_color_border:"Bordure des blocs",card_color_text:"Texte",select_mode:"Sélectionner",select_done:"Terminé",select_mode_hint:"Touche des blocs pour les sélectionner et les grouper. Ctrl+clic fonctionne aussi.",selected_count:"{count} sélectionné(s)",group_selection:"Grouper",clear_selection:"Effacer la sélection",group_parents_hint:"Seulement des appareils avec le même parent",group_name_title:"Nommer le nouveau groupe",group_devices_one:"1 appareil",group_devices_other:"{count} appareils",group_actions:"Actions pour le groupe {name}",diff_group_created:"Groupe « {name} » créé ({devices})",diff_group_renamed:"Groupe « {from} » renommé en « {to} »",diff_group_dissolved:"Groupe « {name} » dissous",diff_group_changed:"Groupe « {name} » modifié ({devices})",summary_group_created:"{count} groupe(s) créé(s)",summary_group_renamed:"{count} groupe(s) renommé(s)",summary_group_dissolved:"{count} groupe(s) dissous",summary_group_changed:"{count} groupe(s) modifié(s)",export_group:"Groupe {n}",error_unknown_group:"{stat} n’est pas un groupe.",error_group_parents_differ:"{stat} n’est pas placé sous le même appareil que ce groupe.",error_group_loop:"Un groupe ne peut pas être déplacé dans lui-même ni sous l’un de ses propres appareils ({stat}).",error_group_name_empty:"Un groupe doit avoir un nom.",error_group_name_taken:"Il existe déjà un groupe nommé {stat} ici.",error_group_exists:"Le groupe {stat} existe déjà.",group_dissolve:"Dissoudre le groupe",suggest_groups:"Proposer des groupes d’après les pièces",suggest_groups_none:"Aucun groupe à proposer : il n’y a pas deux appareils hors groupe sous le même parent dans la même pièce.",sum_create:"Créer un compteur de somme",sum_create_button:"Créer",sum_members:"Capteurs dans la somme",sum_fixed_hint:"Tous les appareils du groupe sont dans la somme ; tu peux ajouter d’autres capteurs.",sum_add:"Ajouter un capteur",sum_remove:"Retirer {name} de la somme",sum_no_sensors:"Aucun autre capteur ne peut être ajouté.",sum_blocked:"Les capteurs signalés ne peuvent pas être additionnés ; le compteur de somme ne peut donc pas être créé.",sum_text:"L’entrée d’aide « {helper} » est créée tout de suite sous Paramètres → Entrées et additionne ces capteurs. C’est une entrée normale de Home Assistant qui reste même si tu annules la modification ou retires Energy Flow Mapper. Son compteur est ensuite ajouté à ton brouillon ; tous les appareils de la somme passent sous lui, les sources restent des sources.",sum_text_replace:"L’entrée d’aide « {helper} » est créée tout de suite sous Paramètres → Entrées et additionne ces capteurs. C’est une entrée normale de Home Assistant qui reste même si tu annules la modification ou retires Energy Flow Mapper. Son compteur prend ensuite la place de {name} dans ton brouillon, avec ses enfants ; les sources restent des sources.",sum_rate_hint:"Chaque compteur de la somme a un capteur de puissance ; une deuxième entrée d’aide « {helper} » additionne donc leur puissance.",sum_rate_hint_water:"Chaque compteur de la somme a un capteur de débit ; une deuxième entrée d’aide « {helper} » additionne donc leur débit.",sum_rate_missing:"Pas de somme de puissance, car ceux-ci n’ont pas de capteur de puissance : {names}.",sum_rate_missing_water:"Pas de somme de débit, car ceux-ci n’ont pas de capteur de débit : {names}.",sum_rate_source_sign:"Pas de somme de puissance : la puissance du réseau et de la batterie ne peut pas être additionnée, car son signe dépend du sens.",sum_rate_source_water:"Pas de somme de débit : le débit d’une source d’eau ne peut pas être ajouté à une somme de débit.",sum_replace:"Remplacer {name}",sum_replace_reason:"Il fait déjà partie de la somme ; sous le nouveau compteur, il serait compté deux fois.",sum_created:"Compteur de somme « {name} » créé et ajouté au brouillon.",sum_solar_use_setup:"Un compteur de somme avec une installation solaire nécessite la configuration guidée « Le solaire alimente ici… » : elle seule vérifie comment compte le compteur de ton circuit, pour que rien ne soit compté deux fois ou de travers. Cette somme n’est donc pas créée.",sum_member_unchecked:"Non vérifié : trop peu de statistiques pour savoir s’il repart de 0",sum_periodic_solar:"Pour une installation solaire dans un circuit, « Le solaire alimente ici… » construit plutôt le compteur brut.",sum_periodic_way:"Que faire : utilise plutôt le capteur du total cumulé de l’appareil, ou crée un compteur à partir de son capteur de puissance (une entrée d’aide intégrale sous Paramètres → Appareils et services → Entrées).",sum_mixed_total:"Un compteur en total (un compteur brut ou net, qui peut aussi baisser) ne peut pas être additionné à des compteurs qui ne font que monter (total_increasing) : Home Assistant n’accepterait pas la somme comme compteur. Garde plutôt ces appareils séparés dans l’arbre.",sum_state_class_list:"Classes d’état : {list}.",sum_solar_save_first:"{names} : une installation solaire a été modifiée seulement dans ton brouillon (ajoutée, retirée ou avec un autre capteur de puissance). Enregistre d’abord, puis crée la somme.",sum_solar_no_device:"La somme n’a aucun appareil dans lequel l’installation solaire pourrait injecter. Retire l’installation solaire de la somme.",sum_solar_is:"Une installation solaire ou une partie : {names}.",sum_solar_open_setup:"Configurer le solaire pour {name}",sum_solar_one_device:"La configuration construit le compteur brut de l’appareil dans lequel l’installation solaire injecte ; il reste ensuite un appareil à part. Additionne les autres appareils sans l’installation solaire.",sum_solar_holders:"Contiennent déjà une installation solaire : {names}. Si l’un d’eux est déjà un compteur brut (consommation avec sa propre installation solaire), marque-le ci-dessous ; sinon retire-le de la somme.",sum_solar_holders_group:"Contiennent déjà une installation solaire : {names}. Si l’un d’eux est déjà un compteur brut (consommation avec sa propre installation solaire), marque-le ci-dessous ; sinon sors-le d’abord du groupe : chaque appareil d’un groupe fait partie de sa somme.",sum_solar_no_device_group:"La somme n’a aucun appareil dans lequel l’installation solaire pourrait injecter. Sors d’abord l’installation solaire du groupe : chaque appareil d’un groupe fait partie de sa somme.",sum_solar_one_device_group:"La configuration construit le compteur brut de l’appareil dans lequel l’installation solaire injecte ; il reste ensuite un appareil à part. Sors d’abord l’installation solaire du groupe, puis additionne le groupe.",sum_solar_group_move:"Sors d’abord l’installation solaire du groupe : chaque appareil d’un groupe fait partie de sa somme.",sum_gross_ok:"{name} est déjà un compteur brut (consommation avec solaire) – additionner quand même",sum_periodic:"Ces compteurs repartent de 0 de temps en temps (chaque jour, par exemple), la somme ne peut donc pas être créée : avec eux, elle baisserait à chacune de leurs remises à zéro, et Home Assistant compterait à nouveau toute la somme. Retire-les de la somme.",sum_periodic_member:"{name} : {evidence}",sum_check_unknown:"Non vérifié : impossible de vérifier si un compteur repart de 0 chaque jour (l’enregistreur n’a pas répondu). Tu peux quand même créer la somme.",sum_check_retry:"Vérifier à nouveau",sum_checking:"Vérification : un compteur repart-il de 0 chaque jour ? …",sum_need_name:"Donne un nom à l’entrée d’aide.",sum_need_member:"Ajoute au moins un capteur.",evidence_utility_meter:"une entrée d’aide compteur de services publics remise à zéro selon un cycle",evidence_last_reset:"son heure de départ (last_reset) change",evidence_drop:"est tombé le {date} à {time} de {before} à {after}",evidence_statistics:"ses statistiques montrent qu’il repart de 0",sum_reason_external:"Statistique externe : une entrée d’aide ne peut pas l’additionner",sum_reason_not_sensor:"Pas un capteur",sum_reason_unavailable:"Introuvable dans Home Assistant",sum_reason_device_class:"La classe d’appareil n’est pas {device_class}",sum_reason_state_class:"La classe d’état n’est pas total ou total_increasing",power_suffix:"Puissance",flow_suffix:"Débit",error_sum_not_possible:"{entity} ne peut pas être additionné : il doit s’agir d’un capteur avec la bonne classe d’appareil et la classe d’état total ou total_increasing.",error_sum_state_classes_differ:"Les capteurs n’ont pas tous la même classe d’état (total ou total_increasing) ; leur somme ne serait donc pas acceptée comme compteur.",error_sum_failed:"Le compteur de somme n’a pas pu être créé.",error_sum_member_rest:"{entity} est la consommation non suivie d’un appareil (un appareil de reste). Il ne peut pas faire partie d’une somme : la somme se compterait elle-même.",error_sum_with_solar:"{entity} est un compteur solaire ou en contient un. Un compteur de somme avec une installation solaire nécessite plutôt la configuration guidée « Le solaire alimente ici… ».",error_template_failed:"L’assistant modèle du compteur n’a pas pu être créé.",error_returned_disabled:"Le capteur d’énergie réinjectée {entity_id} est désactivé. Active-le d’abord dans ses réglages d’entité dans Home Assistant.",error_daily_without_power:"{entity_id} repart de 0 chaque jour ; seule « Depuis la puissance » pourrait donc construire le compteur brut, et il faut pour cela un capteur de puissance pour le circuit et un pour le solaire.",error_solar_already_in_meter:"{entity_id} additionne déjà l’installation solaire ; un compteur brut la compterait donc deux fois. Utilise-le tel quel, ou retire d’abord l’installation solaire de la somme.",error_unsupported_input:"{entity_id} ne peut pas être utilisé dans le compteur brut : il doit s’agir d’un capteur avec une unité d’énergie ou de puissance.",error_daily_check_failed:"La vérification si les compteurs de {entity_id} repartent de 0 chaque jour n’a pas pu se faire : l’enregistreur n’a pas répondu à temps. Réessaie dans un instant.",error_input_not_ready:"{entity_id} n’a pas de valeur pour le moment, la valeur de départ du compteur brut ne peut donc pas être fixée. Réessaie quand il indique une valeur.",discard_title:"Abandonner le brouillon ?",discard_confirm:"Les {count} modifications du brouillon seront perdues. Impossible de revenir en arrière.",tools:"Outils",help:"Aide",sum_name_exists:"Une entité nommée « {name} » existe déjà. La nouvelle entrée d’aide aurait le même nom ; choisis-en un autre pour les distinguer.",power_sensor:"Capteur de puissance …",flow_sensor:"Capteur de débit …",power_variant_single:"Standard",power_variant_inverted:"Inversé",power_variant_two:"Deux capteurs",power_none:"Aucun",power_same_device:"Même appareil",power_sensor_label:"Capteur de puissance",flow_sensor_label:"Capteur de débit",power_variant_single_grid:"Un capteur : positif lors du soutirage du réseau, négatif lors de l’injection.",power_variant_inverted_grid:"Un capteur au signe inverse : positif lors de l’injection, négatif lors du soutirage du réseau.",power_variant_two_grid:"Un capteur pour la puissance importée et un pour la puissance exportée, chacun positif.",power_variant_single_battery:"Un capteur : positif en décharge, négatif en charge.",power_variant_inverted_battery:"Un capteur au signe inverse : positif en charge, négatif en décharge.",power_variant_two_battery:"Un capteur pour la puissance de décharge et un pour la puissance de charge, chacun positif.",hints:"Remarques",hint_returned_energy:"Son appareil compte aussi l’énergie réinjectée ({entity}). Si une installation solaire alimente ce circuit, ce compteur ne voit que ce que le circuit tire de la maison, pas ce que l’installation solaire y produit.",hint_returned_energy_disabled:"Son appareil a aussi un capteur d’énergie réinjectée ({entity}), qui est désactivé, et ce circuit a réinjecté de l’énergie récemment (sa puissance est passée sous 0). Si une installation solaire alimente ce circuit, ce compteur ne voit que ce que le circuit tire de la maison, pas ce que l’installation solaire y produit.",hint_daily_in_sum:"Cette somme mélange des compteurs qui repartent de 0 chaque jour avec des compteurs qui ne le font pas : {names}. La somme chute alors une fois par jour, et Home Assistant compte à nouveau toute la somme. Dans l’entrée d’aide, utilise plutôt un compteur qui ne se remet pas à zéro (pour une installation solaire, une intégrale de sa puissance).",hint_power_available:"Son appareil a un capteur de puissance qui n’est pas défini : {entity}.",hint_flow_available:"Son appareil a un capteur de débit qui n’est pas défini : {entity}.",hint_set_power:"Définir le capteur de puissance",hint_set_flow:"Définir le capteur de débit",hint_open_helper:"Ouvrir les réglages de l’entrée d’aide",hint_dismiss:"Masquer",hint_dismiss_title:"Masquer cette remarque pour de bon. « Afficher à nouveau les suggestions ignorées » la ramène.",hint_dismiss_event_title:"Masquer cette remarque pour cet événement seulement. Un nouvel événement s’affiche à nouveau.",hint_children_solar:"Peut-être qu’une installation solaire alimente ce circuit : son compteur ne voit alors pas ce qu’elle y produit, et les appareils enfants semblent consommer plus.",hint_readme:"Plus d’infos dans le README",hint_show_sensor:"Afficher le capteur",hint_minutes:"{count} min",hint_hours:"{count} h",hint_gross_off_down:"{meter} a baissé de {drop} dans l’heure de {time} le {date}.",hint_gross_off_down_power:"{meter} a baissé de {drop} dans l’heure de {time} le {date} ; sa puissance brute donnait {power}.",hint_gross_off_less:"{meter} a compté {change} dans l’heure de {time} le {date}, nettement moins que ce que donnait sa puissance brute ({power}).",hint_gross_off_more:"{meter} a compté {change} dans l’heure de {time} le {date}, nettement plus que ce que donnait sa puissance brute ({power}).",hint_gross_off_counted:"{meter} a compté {change} dans l’heure de {time} le {date}.",hint_gross_off_input:"Le compteur {input} a probablement été remis à zéro ou remplacé : il est tombé à moins de la moitié dans cette heure, et le compteur brut garde ce saut. Tu peux retirer ce saut des statistiques dans Outils de développement → Statistiques (voir le README).",hint_gross_off_input_net:"Le compteur {input} a probablement été remis à zéro ou remplacé : il est tombé à moins de la moitié dans cette heure, et le compteur brut garde ce saut. Un compteur qui compte dans les deux sens baisse aussi pendant que le circuit injecte, mais rarement autant. Tu peux retirer ce saut des statistiques dans Outils de développement → Statistiques (voir le README).",hint_gross_off_solar_term:"Son entrée d’aide pour l’énergie du solaire a compté nettement moins que le solaire lui-même dans cette heure : la puissance du solaire n’avait pas de valeur (inconnue, ou indisponible plus de 10 minutes), ou Home Assistant ne tournait pas. Cette énergie solaire manque au compteur brut ; il n’y a rien à corriger.",hint_gross_off_sign:"Le compteur compte avec des compteurs d’énergie, il est donc probablement juste ; c’est sa puissance brute qui diffère. Soit son signe est faux, soit le compteur s’est arrêté un moment puis a rattrapé : un tel saut unique quitte la remarque de lui-même après 7 jours. Si la puissance brute a le mauvais signe, mets le capteur de puissance de l’appareil sur « Aucun » : le compteur continue de compter, seule sa valeur actuelle disparaît. Après l’enregistrement, la remarque disparaît.",hint_gross_off_sign_power:"Ce compteur brut compte sa puissance brute, et cette puissance est passée sous 0. Si la puissance du circuit a le mauvais signe, le compteur compte faux lui aussi : recrée le compteur brut avec la puissance du circuit inversée. Si une batterie ou autre chose injecte dans le circuit, il n’y a pas de solution : un compteur brut ne peut pas compter cela.",hint_gross_off_below_zero:"Un compteur brut de consommation ne doit pas passer sous 0. Soit autre chose que le solaire injecte dans le circuit (une batterie, un second onduleur), soit ses entrées sont mélangées (soutirage et réinjection inversés, ou un compteur net qui compte dans l’autre sens). Recrée le compteur brut avec la bonne méthode. Un compteur brut ne peut pas compter une batterie qui injecte : remets alors le compteur propre du circuit avec ⋮ → « Remplacer par … ».",hint_gross_off_unclear:"Les statistiques ne montrent pas pourquoi.",hint_gross_unknown:"{meter} n’avait pas de valeur pendant {length} à partir de {time} le {date}.",hint_gross_unknown_power:"{meter} n’a pas pu compter pendant {length} à partir de {time} le {date}.",hint_gross_unknown_input:"{input} n’en avait pas non plus pendant ce temps, et le compteur brut a besoin de tous ses capteurs. Vérifie ce capteur.",hint_gross_unknown_inputs:"Le compteur brut a besoin de tous ses capteurs ; vérifie ceux dont il est fait.",hint_solar_term_short:"Le {date}, l’entrée d’aide {term} a compté {term_energy} de l’énergie de ce solaire, nettement moins que le solaire lui-même ({source_energy}). La puissance du solaire n’avait pas de valeur (inconnue, ou indisponible plus de 10 minutes), ou Home Assistant ne tournait pas ; cette énergie manque aux compteurs bruts qui utilisent l’entrée d’aide. Il n’y a rien à corriger ; si cela arrive souvent, vérifie le capteur de puissance du solaire.",hint_solar_term_high:"Le {date}, l’entrée d’aide {term} a compté {term_energy} de l’énergie de ce solaire, nettement plus que le solaire lui-même ({source_energy}). La puissance du solaire garde peut-être une valeur alors que rien n’est produit (une valeur figée la nuit), elle mesure peut-être autre chose (le côté continu ou batterie), ou le compteur d’énergie du solaire compte une partie de la journée en retard, après minuit. Vérifie le capteur de puissance du solaire.",solar_setup:"Le solaire alimente ici…",solar_setup_title:"Le solaire alimente {name}",solar_setup_intro:"L’installation solaire alimente ce circuit, et les appareils qui y sont branchés consomment son énergie avant qu’elle n’atteigne le compteur. Le compteur indique donc moins que ce qu’ils consomment, voire devient négatif. La configuration crée un compteur brut : ce que les appareils de ce circuit consomment vraiment.",solar_setup_no_solar:"La configuration a besoin d’une source solaire dans le tableau de bord énergie. Ajoutes-en d’abord une, puis relance la configuration.",solar_setup_source:"Installation solaire",solar_setup_set_solar_power:"Définir le capteur de puissance du solaire",solar_setup_open_settings:"Ouvrir ses réglages",solar_setup_preview:"Ce qui est créé",solar_setup_energy:"Une entrée d’aide modèle pour l’énergie brute, {formula} :",solar_setup_offset:"Les {offset} kWh sont ajoutés pour que le compteur brut commence au-dessus de 0 : les réglages d’énergie de Home Assistant signalent un compteur dont l’état est sous 0. Ils ne changent rien à ce qu’il compte.",solar_setup_power:"Une entrée d’aide modèle pour la puissance brute, {formula} :",solar_setup_text:"Les entrées d’aide sont créées tout de suite sous Paramètres → Entrées. Ce sont des entrées normales de Home Assistant qui restent même si tu annules la modification ou retires Energy Flow Mapper. Le compteur brut prend ensuite la place de {name} dans ton brouillon, avec ses appareils enfants et son groupe, et le nom que tu as donné à {name}, s’il y en a un. Il reçoit la puissance brute comme capteur de puissance. Enregistre comme d’habitude.",solar_setup_text_no_power:"Les entrées d’aide sont créées tout de suite sous Paramètres → Entrées. Ce sont des entrées normales de Home Assistant qui restent même si tu annules la modification ou retires Energy Flow Mapper. Le compteur brut prend ensuite la place de {name} dans ton brouillon, avec ses appareils enfants et son groupe, et le nom que tu as donné à {name}, s’il y en a un. Enregistre comme d’habitude.",solar_setup_button:"Configurer",solar_setup_done:"Compteur brut « {name} » créé ; il prend la place de {old} dans le brouillon.",solar_setup_created_only:"Compteur brut « {name} » créé. Il n’a pas pu prendre la place de {old} dans le brouillon ; mets-le à sa place avec « Remplacer par … ».",solar_gross_name:"{name} brut",solar_gross_power_name:"{name} puissance brute",solar_setup_method:"Comment construire le compteur brut ?",solar_method_em:"Compteur EM : brut = consommé − réinjecté + solaire",solar_method_em_hint:"Pour un compteur qui compte séparément ce que le circuit consomme et ce qu’il réinjecte, comme un Shelly Pro EM.",solar_method_plug:"Prise ou interrupteur : brut = énergie − 2 × réinjecté + solaire",solar_method_plug_hint:"Pour une prise ou un interrupteur Shelly dont « Énergie » compte dans les deux sens.",solar_method_net:"Compteur net : brut = compteur + solaire",solar_method_net_hint:"Pour un compteur qui décompte pendant que le circuit réinjecte.",solar_method_power:"Depuis la puissance : brut = intégrale de (puissance du circuit + puissance solaire)",solar_method_power_hint:"Juste pour tout appareil dont la puissance du circuit a un signe ; l’énergie est une estimation à partir de la puissance.",solar_method_suggested:"Suggéré",reason_rule_shelly_em:"correspond à ton appareil ({device})",reason_rule_shelly_plug:"correspond à ton appareil ({device}) : son « Énergie » compte dans les deux sens",reason_rule_shelly_consumed:"correspond à ton appareil ({device}) : « Énergie consommée » ne compte que ce qu’il consomme",reason_rule_net_negative:"correspond à ton compteur : il est passé sous 0 ces derniers jours",reason_power_signed:"vérifié : sa puissance est passée sous 0 ces derniers jours, elle a donc un signe",reason_unverified_against_rule:"non vérifié – ce n’est pas la règle de ton appareil, ou pas le capteur d’énergie réinjectée auquel elle se fie ; à choisir seulement si tu sais que ton compteur compte ainsi",reason_unverified_may_reset:"non vérifié – ce compteur repart peut-être de 0 après une coupure de courant",reason_unverified_net:"non vérifié – à choisir seulement si ton compteur décompte pendant la réinjection ; il n’est jamais passé sous 0 ces derniers jours",reason_unverified_no_data:"non vérifié – un de ses compteurs n’a pas de statistiques ces derniers jours ; indique ci-dessous s’il repart de 0 chaque jour",reason_unverified_power_unsigned:"non vérifié – le circuit n’a jamais réinjecté ces derniers jours, on ne sait donc pas si sa puissance a un signe",reason_net_needs_signed_meter:"non proposé – le compteur ne fait que monter (total increasing), Home Assistant lirait donc chaque baisse comme une remise à zéro",reason_no_returned_sensor:"non proposé – son appareil n’a pas de capteur d’énergie réinjectée",reason_daily_input:"non proposé – un de ses compteurs repart de 0 chaque jour",reason_unsupported_input:"non proposé – un de ses compteurs n’a pas d’unité d’énergie lisible",reason_no_power:"non proposé – il faut un capteur de puissance pour le circuit et un pour le solaire",reason_unusable_power:"non proposé – le capteur de puissance du circuit est désactivé ou n’a pas d’unité de puissance lisible",solar_setup_drawn:"Compteur de ce que le circuit consomme",solar_setup_returned:"Capteur d’énergie réinjectée",solar_setup_choose:"Choisir …",solar_setup_disabled_option:"{entity} (désactivé dans Home Assistant)",solar_setup_disabled_sensor:"{entity} est désactivé dans Home Assistant. La configuration ne l’active pas à ta place.",solar_setup_inputs:"Compteurs et leurs statistiques",solar_setup_daily:"Repart de 0 chaque jour (périodique)",solar_setup_lifetime:"Continue de compter (ne repart jamais de 0)",solar_setup_daily_locked:"Fixé : {evidence}.",solar_setup_daily_hint:"Présélectionné d’après les statistiques ; change-le si tu sais mieux.",evidence_lifetime:"a augmenté ces derniers jours sans repartir de 0",evidence_no_data:"pas de statistiques ces derniers jours",solar_setup_power_title:"Puissance",solar_setup_circuit_power:"Circuit : {entity} ({from})",solar_setup_solar_power:"Solaire : {entity} ({from})",solar_setup_circuit_none:"Circuit : pas de capteur de puissance",solar_setup_solar_none:"Solaire : pas de capteur de puissance",solar_setup_from_draft:"de ton brouillon",solar_setup_from_saved:"enregistré",solar_setup_from_paired:"trouvé sur son appareil",solar_setup_live:"Maintenant : circuit {circuit} + solaire {solar} = {gross}",solar_setup_live_hint:"Vérifie que cela correspond à ce qui fonctionne en ce moment : pendant que le circuit réinjecte, sa puissance est négative.",solar_setup_invert:"Inverser la puissance du circuit",solar_setup_invert_hint:"Pour un capteur de puissance positif pendant que le circuit réinjecte.",solar_setup_power_history:"La nouvelle énergie brute commence à 0 et n’a pas d’historique ; c’est une estimation à partir de la puissance.",solar_setup_counter_night:"{solar} n’a pas de capteur de puissance, son compteur est donc utilisé tel quel. La nuit, le compteur brut peut faire une pause, et la consommation de la nuit arrive alors le matin ; les totaux restent justes.",solar_setup_hold:"Tant que le solaire est « indisponible », sa dernière puissance est conservée jusqu’à 10 minutes, puis elle compte comme 0. Un état « inconnu » et un état restauré après un redémarrage comptent tout de suite comme 0.",solar_setup_reuse:"Utilise l’entrée d’aide d’énergie solaire existante {entity}.",solar_setup_role_solar_power:"Une entrée d’aide modèle pour la puissance du solaire, 0 tant qu’il est hors ligne :",solar_setup_role_solar_energy:"Une entrée d’aide intégrale pour l’énergie du solaire, à partir de cette puissance :",solar_setup_role_energy_power:"Une entrée d’aide intégrale pour l’énergie brute, à partir de la puissance brute :",solar_term_power_name:"{name} (0 hors ligne)",solar_setup_retry:"Réessayer",solar_setup_check_again:"Vérifier à nouveau",solar_setup_why_solar:"Choisis une installation solaire.",solar_setup_why_checking:"Vérification en cours …",solar_setup_why_failed:"La vérification a échoué ; réessaie.",solar_setup_why_method:"Choisis comment le compteur brut est construit.",solar_setup_why_blocked:"Résous d’abord le problème ci-dessus.",solar_setup_why_names:"Donne un nom à chaque entrée d’aide.",solar_setup_conflict:"Tes réglages énergie ont changé entre-temps. La vérification a été relancée dessus : regarde-la, puis configure à nouveau.",error_solar_needs_power:"{entity_id} n’a pas de capteur de puissance, et son compteur repart peut-être de 0. Cette installation solaire a besoin d’un capteur de puissance.",error_solar_needs_data:"{entity_id} n’a pas de capteur de puissance, et ses statistiques ne montrent pas encore que son compteur ne repart jamais de 0 (il doit augmenter sur deux jours). Définis le capteur de puissance du solaire, ou attends un jour ou deux.",error_no_safe_method:"Aucune méthode ne convient à {entity_id} : il faut un capteur d’énergie réinjectée sur son appareil, un compteur qui décompte pendant la réinjection, ou des capteurs de puissance pour le circuit et le solaire.",error_not_offered:"{entity_id} n’est pas (plus) proposé ici. La vérification a été relancée.",error_choose_returned:"Choisis ci-dessus le capteur d’énergie réinjectée.",error_input_disabled:"{entity_id} est désactivé dans Home Assistant. Active-le d’abord dans ses réglages ; la configuration ne l’active pas à ta place.",error_values_changed:"Les valeurs de {entity_id} ont changé entre-temps, la valeur de départ n’est donc plus juste. La vérification a été relancée : regarde-la, puis configure à nouveau.",reason_gross_power_needs_signed:"Sans puissance en direct : la puissance du circuit n’est jamais passée sous 0 ces derniers jours, son signe est donc incertain",solar_setup_method_gone:"La méthode choisie n’est plus possible – choisis-en une autre ci-dessus.",solar_setup_power_refused_used:"{entity}, le capteur de puissance de {owner} dans ton brouillon, est déjà utilisé ailleurs dans le tableau de bord énergie ou est un compteur de cette configuration ; la configuration ne peut donc pas l’utiliser.",solar_setup_power_refused_not_power:"{entity}, le capteur de puissance de {owner} dans ton brouillon, n’est pas un capteur de puissance (il faut la classe d’appareil puissance et une unité comme W ou kW) ; la configuration ne peut donc pas l’utiliser.",solar_setup_power_refused_ours:"{entity}, le capteur de puissance de {owner} dans ton brouillon, est une puissance brute créée par cette configuration ; elle compterait le solaire deux fois.",solar_setup_set_circuit_power:"Définir le capteur de puissance de {name}",solar_setup_why_power:"Choisis d’abord un autre capteur de puissance.",solar_setup_missing_power:"{name} n’a pas de capteur de puissance.",evidence_unchecked:"non vérifié – les statistiques n’ont pas pu être lues",solar_setup_daily_question:"{name} : repart-il de 0 chaque jour ?",solar_term_energy_name:"{name} énergie",solar_setup_power_not_kept:"La puissance actuelle de {device} n’est pas reprise, car elle est nette. Une puissance en direct ne peut pas être ajoutée plus tard ; si tu en veux une, configure ceci seulement quand le circuit aura réinjecté une fois.",solar_setup_unusable_power:"{entity}, le capteur de puissance de {name}, est désactivé ou n’a pas d’unité de puissance lisible.",solar_block_free:"{solar} : où alimente-t-elle ?",solar_block_free_hint:"Fais-la glisser sur le circuit qu’elle alimente, ou sur Maison si elle injecte au raccordement de la maison.",solar_block_strip:"Une installation solaire n’est pas encore placée",solar_block_placed_title:"Glisse-la sur un autre circuit pour la déplacer ; clique pour plus.",solar_block_placed:"{solar} est placée sur {device}.",solar_block_removed:"{solar} n’est plus placée.",solar_place_text:"{solar} alimente {device}. Seul le diagramme le montre ; les paramètres d’énergie ne changent pas.",solar_place_move:"Pour la déplacer, fais glisser le bloc solaire sur un autre circuit.",solar_place_replace_hint:"Le compteur de {device} compte l’installation solaire. Pour revenir au vrai compteur, remplace-le.",solar_place_remove:"Retirer le placement",solar_setup_place_only:"Mon compteur compte déjà l’installation solaire : seulement la placer ici",solar_setup_intro_inner:"{solar} est placée sur {place}, en dessous de {name}, et y reste. Ici, c’est {name} qui est configuré : ce compteur mesure plus que ce circuit, mais il lui manque aussi l’installation solaire.",solar_above_title:"Compteurs au-dessus de ce circuit",solar_above_intro:"Ces compteurs mesurent {name} et plus encore. L’énergie de {solar} consommée dans {name} ne passe jamais par eux : ils indiquent donc trop peu, sauf s’ils la comptent autrement. Chaque compteur coché est aussi remplacé par un compteur brut, dans la même étape.",solar_above_live:"Maintenant {now} → nouveau {then}.",solar_above_used:"Les appareils en dessous consomment {used}.",solar_above_used_part:"Les appareils en dessous consomment au moins {used} (tous n’ont pas de valeur).",solar_above_why_fed_in:"Sûr : ces 3 derniers jours, sa puissance est restée sous 0 pendant des heures en plein soleil. Il ne compte donc pas l’installation solaire.",solar_above_why_children:"Sûr : comparé aux appareils en dessous sur les 3 derniers jours, il lui manque l’installation solaire dès que le soleil brille.",solar_above_why_counts:"Probablement correct ainsi : ces 3 derniers jours, il indique ce que consomment les appareils en dessous, avec et sans soleil. Il semble donc déjà compter l’installation solaire. C’est pareil quand quelque chose qui n’est pas dans ton arborescence, comme une borne de recharge, consomme le surplus solaire ; dans ce cas, coche-le.",solar_above_why_device:"Sûr d’après l’appareil : il ne compte que ce qui le traverse, ce qui n’est pas le cas de l’énergie solaire consommée en dessous.",solar_above_why_gross:"Sûr : c’est un compteur brut créé pour une autre installation solaire, il ne contient pas celle-ci.",solar_above_why_mismatch:"Pas sûr : ses valeurs ne correspondent pas aux appareils en dessous, ni avec ni sans l’installation solaire. Une batterie ou une autre installation solaire pas encore placée injecte peut-être, un appareil est mal placé, ou son capteur de puissance est inversé. Dans ce dernier cas, configure {name} séparément (⋮ → « Le solaire alimente ici… ») : il y a un réglage pour cela.",solar_above_why_dark:"Pas encore sûr : ces 3 derniers jours, il y a eu trop peu de soleil pour voir s’il compte déjà l’installation solaire. Regarde de nouveau après deux jours ensoleillés, ou décide avec les points ci-dessous.",solar_above_why_unknown:"Pas sûr : les 3 derniers jours ne montrent pas s’il compte déjà l’installation solaire, par exemple parce que des valeurs de puissance manquent. Regarde les points ci-dessous, puis décide.",solar_above_sign:"Pas présélectionné, car un point reste ouvert : ce compteur n’a encore jamais réinjecté. Quand le solaire produit plus que ce qui est consommé, sa puissance doit passer sous 0. La plupart des compteurs le font : dans ce cas, coche-le. Quelques-uns indiquent seulement combien passe, pas dans quel sens ; la nouvelle valeur serait alors beaucoup trop élevée.",solar_above_creates:"Pour chaque compteur coché, les entrées « … brut » et « … puissance brute » sont aussi créées.",solar_above_also:"Il manque aussi {solars} à {name}. Configure-la ensuite sur son propre circuit ; {name} réapparaîtra alors dans cette liste.",solar_above_method:"Mode de calcul",solar_above_blocked:"{name} est laissé de côté ici, le reste peut être configuré. Une fois ce point réglé, configure-le sur {name} (⋮ → « Le solaire alimente ici… »).",solar_above_off:"Reste tel quel. S’il ne compte pas {solar}, la consommation non suivie sous {name} reste trop basse en plein soleil, ou passe sous 0. Tu peux le faire plus tard sur {name} (⋮ → « Le solaire alimente ici… »).",solar_above_history:"Un compteur brut calculé à partir de la puissance commence à 0 et n’a pas d’historique. L’ancien compteur garde son historique dans Home Assistant.",solar_above_check:"Ce qu’il faut vérifier",solar_above_check_value:"La nouvelle valeur doit correspondre à ce que consomment les appareils en dessous, ou un peu plus. Si elle est nettement plus basse, ou environ deux fois plus élevée, ne coche pas le compteur.",solar_above_check_sun:"Compare pendant que {solar} produit : sans soleil, les deux valeurs sont identiques et on ne voit rien.",solar_above_check_counts:"Tu ne sais pas si un compteur compte déjà l’installation solaire ? Ouvre l’historique de sa puissance pour une journée ensoleillée. Si elle baisse quand le soleil arrive, ou passe sous 0, il ne la compte pas : coche-le. Si elle reste à ce que consomment les appareils, ne le coche pas.",solar_above_check_saved:"Après l’enregistrement, regarde la consommation non suivie vers midi : une petite valeur est normale, nettement sous 0 ne l’est pas.",solar_above_check_keep:"Garde les compteurs d’origine et leurs capteurs dans Home Assistant : les compteurs bruts les lisent.",solar_setup_done_above:"Compteurs bruts créés ; ils prennent les places de {names} dans le brouillon. Vérifie et enregistre.",hint_solar_above:"{solar} injecte sur {device}, en dessous de ce compteur, mais ce compteur ne la compte pas. En plein soleil, il indique trop peu, et la consommation non suivie en dessous est trop basse ou passe sous 0. Remplace-le aussi par un compteur brut ; l’installation solaire reste sur {device}.",hint_solar_above_unclear:"{solar} injecte sur {device}, en dessous de ce compteur, et il n’est pas clair si ce compteur la compte. Regarde sa puissance un jour ensoleillé : si elle baisse quand le soleil arrive, ou passe sous 0, remplace-le aussi par un compteur brut. S’il indique ce que les appareils consomment vraiment, tout va bien : masque cette remarque.",hint_solar_above_mismatch:"{solar} injecte sur {device}, en dessous de ce compteur, mais ses valeurs ne correspondent pas aux appareils en dessous, ni avec ni sans l’installation solaire. Son capteur de puissance est peut-être inversé, une batterie ou une autre installation solaire pas encore placée injecte, ou un appareil est mal placé. Vérifie cela d’abord. Remplace-le ensuite aussi par un compteur brut, ou masque cette remarque si le compteur est juste.",hint_solar_above_also:"Il en va de même pour : {solars}.",hint_solar_above_setup:"Configurer un compteur brut…",solar_gross_more_name:"{name} + {solar}",solar_gross_more_power_name:"{name}, puissance",solar_above_blocked_returned:"{name} a besoin d’un capteur d’énergie réinjectée, et il n’y en a aucun, ou plusieurs, qui convienne avec certitude : il faut le choisir dans la configuration de {name} (⋮ → « Le solaire alimente ici… »).",solar_above_blocked_power:"{entity}, le capteur de puissance de {name} dans ton brouillon, ne peut pas servir au calcul. Choisis-en un autre pour {name}.",hint_solar_here:"{solar} est placée ici comme si ce compteur la comptait, mais sa puissance montre que ce n’est pas le cas : en plein soleil, elle est plus basse de ce que produit l’installation. Configure un compteur brut, ou fais glisser le bloc solaire là où elle injecte vraiment.",hint_solar_elsewhere:"{solar} est placée sur {device}, mais ce compteur la compte encore, donc deux fois. Remplace ce compteur par le vrai.",solar_block_pick:"Choisir le circuit…",solar_block_move:"Déplacer vers un autre circuit…",solar_pick_title:"Où {solar} alimente-t-elle ?",solar_pick_hint:"Choisis le circuit que l’installation solaire alimente.",solar_pick_none:"Aucun circuit ne convient encore à {solar}. Ajoute d’abord comme appareil le circuit qu’elle alimente.",solar_howto_title:"Une installation solaire alimente-t-elle un circuit ?",solar_howto_text:"Pour montrer où elle alimente, ajoute-la d’abord comme source : « Production solaire » en haut, comme Home Assistant la connaît. Son bloc apparaît ensuite ici, à faire glisser sur son circuit.",solar_howto_button:"Ajouter la production solaire",solar_place_home:"Au raccordement de la maison (dans aucun circuit)",solar_block_at_home:"{solar} injecte au raccordement de la maison.",solar_source_at_home:"Injecte au raccordement de la maison.",solar_source_in:"Alimente {device}.",battery_direction_hint:"Cette batterie est mesurée par sens. Modifie-la dans les paramètres d’énergie de Home Assistant.",rest_create:"Suivre comme appareil",rest_create_here:"Créer comme appareil",rest_menu_title:"Consommation non suivie de {parent}",rest_suffix:"non suivi",rest_power_suffix:"puissance",rest_title:"Consommation non suivie comme appareil",rest_text:"« {name} » devient un appareil sous {parent} et compte ce que les appareils en dessous ne comptent pas : {parent} moins {children}.",rest_text_home:"« {name} » devient un appareil de premier niveau et compte ce qu’aucun appareil ne couvre : la consommation de la maison moins {children}.",rest_power_yes:"Sa puissance est aussi calculée, comme « {helper} ».",rest_power_no:"Sans puissance : il faut pour cela un capteur de puissance à {parent} et à chaque appareil en dessous.",rest_power_no_home:"Sans puissance : il faut pour cela un compteur de la maison avec capteur de puissance et un capteur de puissance à chaque appareil de premier niveau.",rest_follows:"Les entrées d’aide sont créées tout de suite et suivent d’elles-mêmes les réglages d’énergie. L’appareil est ajouté à ton brouillon ; Enregistrer l’ajoute au tableau de bord énergie.",rest_check_unknown:"Non vérifié : impossible de vérifier si un appareil en dessous repart de 0 chaque jour (l’enregistreur n’a pas répondu). Ce sera vérifié à nouveau à la création.",rest_missing_now:"Sans valeur pour le moment : {names}. Sa consommation compte comme non suivie jusqu’à son retour ; rien d’autre ne change.",rest_reason_no_parent:"Cet appareil n’est plus dans le brouillon.",rest_reason_no_children:"Rien n’est inclus en dessous, il n’y a donc pas de consommation non suivie.",rest_reason_no_home:"Sans compteur de la maison ni import réseau, la consommation de la maison n’est pas connue.",rest_reason_external:"Une statistique externe est concernée, qu’une entrée d’aide ne peut pas lire.",rest_reason_daily:"Un compteur qu’il compterait se remet à zéro chaque jour : {meters}. La consommation non suivie ne peut donc pas être comptée de façon fiable. Utilise à cet endroit un compteur qui continue de compter, par exemple le total. S’il n’y en a pas, crée pour cela une entrée d’aide « Compteur de services publics » avec « Pas de cycle ».",rest_reason_exists:"Il a déjà un appareil pour sa consommation non suivie.",rest_created:"« {name} » créé et ajouté au brouillon.",rest_add_power:"Ajouter la puissance",rest_power_added:"Capteur de puissance « {name} » créé et ajouté au brouillon.",rest_mark:"Consommation non suivie de {parent}, tenue à jour par Energy Flow Mapper",rest_auto_removed:"« {name} » n’est plus nécessaire : il est retiré et ses entrées d’aide sont supprimées.",rest_auto_power_removed:"« {name} » ne peut plus calculer sa puissance, car {parent} ou un appareil en dessous n’a pas de capteur de puissance : son capteur de puissance est retiré et l’entrée d’aide de puissance supprimée.",rest_auto_power_removed_home:"« {name} » ne peut plus calculer sa puissance, car il faut pour cela un compteur de la maison avec capteur de puissance et un capteur de puissance à chaque appareil de premier niveau : son capteur de puissance est retiré et l’entrée d’aide de puissance supprimée.",rest_problem_power:"« {name} » ne peut plus calculer sa puissance, car {parent} ou un appareil en dessous n’a pas de capteur de puissance. Le prochain enregistrement dans le panneau retire son capteur de puissance et supprime l’entrée d’aide de puissance.",rest_problem_power_home:"« {name} » ne peut plus calculer sa puissance, car il faut pour cela un compteur de la maison avec capteur de puissance et un capteur de puissance à chaque appareil de premier niveau. Le prochain enregistrement dans le panneau retire son capteur de puissance et supprime l’entrée d’aide de puissance.",rest_problem_not_counting:"{parent} a déjà un autre appareil pour sa consommation non suivie, « {name} » ne compte donc rien. Retire l’un des deux.",rest_problem_pending:"« {name} » attend la valeur d’un compteur indispensable avant de compter à nouveau.",rest_problem_no_parent:"L’appareil auquel « {name} » appartient n’est plus dans les réglages d’énergie, il ne compte donc rien. Retire-le.",rest_problem_no_children:"Plus rien n’est inclus sous {parent}, « {name} » ne compte donc rien. Retire-le.",rest_problem_no_home:"Sans compteur de la maison ni import réseau, la consommation de la maison n’est pas connue, « {name} » ne compte donc rien.",rest_problem_external:"« {name} » ne compte rien : une statistique externe est concernée, qu’une entrée d’aide ne peut pas lire. Retire-le, ou utilise un capteur au lieu de la statistique externe.",rest_problem_daily:"« {name} » ne compte rien : un compteur qu’il utilise ({parent}, un appareil en dessous ou une source) se remet à zéro chaque jour. Retire-le, ou utilise un compteur qui continue de compter.",rest_problem_daily_meters:"« {name} » ne compte rien, car un compteur qu’il utilise se remet à zéro chaque jour : {meters}. Utilise à cet endroit un compteur qui continue de compter, ou retire « {name} ».",rest_problem_unknown:"« {name} » ne peut pas compter pour le moment.",rest_problem_id_taken:"« {name} » ne peut pas être recréé : une autre entité a maintenant son identifiant d’entité. Renomme cette entité, ou retire cet appareil.",rest_removed_outside:"« {name} » n’est plus dans les réglages d’énergie. Supprimer ses entrées d’aide ?",rest_power_unused:"« {power} » n’est plus le capteur de puissance de « {name} », il ne compte donc rien. Le remettre comme capteur de puissance, ou supprimer l’entrée d’aide ?",rest_delete_helpers:"Supprimer les entrées d’aide",rest_delete_power_helper:"Supprimer l’entrée d’aide de puissance",rest_helpers_deleted:"Les entrées d’aide de « {name} » sont supprimées.",rest_power_helper_deleted:"L’entrée d’aide de puissance de « {name} » est supprimée.",rest_sync_failed:"« {name} » n’a pas pu être mis à jour : ses entrées d’aide peuvent ne pas correspondre aux réglages d’énergie tant qu’un nouvel essai n’a pas réussi.",rest_sync_failed_many:"{count} appareils de reste n’ont pas pu être mis à jour : leurs entrées d’aide peuvent ne pas correspondre aux réglages d’énergie tant qu’un nouvel essai n’a pas réussi.",rest_retry:"Réessayer",rest_sync_done:"Appareils de reste mis à jour.",error_rest_no_parent:"Cet appareil n’est pas dans les réglages d’énergie enregistrés, il n’a donc pas de consommation non suivie.",error_rest_no_children:"Rien n’est inclus sous cet appareil, il n’y a donc pas de consommation non suivie.",error_rest_no_home:"Les réglages d’énergie n’ont ni compteur de la maison ni source réseau ou solaire pour calculer la consommation de la maison.",error_rest_external:"Une entrée est une statistique externe qu’une entrée d’aide ne peut pas lire. La consommation non suivie ne peut pas être calculée.",error_rest_daily:"Un compteur concerné se remet à zéro chaque jour : {meters}. La consommation non suivie ne peut donc pas être calculée de façon fiable. Utilise à cet endroit un compteur qui continue de compter, par exemple le total. S’il n’y en a pas, crée pour cela une entrée d’aide « Compteur de services publics » avec « Pas de cycle ».",error_rest_exists:"Cet appareil a déjà un appareil de reste.",error_rest_inputs_unavailable:"Aucune valeur de {meters}, ni maintenant ni auparavant : il manque un relevé pour calculer. Vérifie dans Home Assistant s’il est disponible, puis réessaie.",error_rest_unknown:"Ce n’est pas un appareil de reste créé par Energy Flow Mapper dans les réglages d’énergie enregistrés.",error_rest_power_exists:"Cet appareil de reste a déjà un capteur de puissance.",error_rest_no_power:"L’appareil ou l’un des appareils en dessous n’a pas de capteur de puissance, la puissance ne peut donc pas être calculée.",error_rest_name_empty:"Le nom ne doit pas être vide.",error_rest_not_removed:"Cet appareil de reste est encore dans les réglages d’énergie, ou il n’a pas été créé par Energy Flow Mapper. Seules les entrées d’aide d’un appareil de reste retiré des réglages d’énergie peuvent être supprimés ici.",error_rest_power_in_use:"Cette entrée d’aide de puissance est encore le capteur de puissance de son appareil de reste, ou elle n’a pas été créée par Energy Flow Mapper. Seule une entrée d’aide de puissance que son appareil n’utilise plus peut être supprimée ici."},it:{title:"Energy Flow Mapper",menu:"Menu",more:"Altro",reload:"Ricarica",undo:"Annulla l’ultimo salvataggio",backups:"Backup",loading:"Caricamento …",load_failed:"Non è stato possibile caricare le impostazioni energetiche.",sources_hint:"Trascina un sensore libero su una fonte o tocca una fonte. I prezzi si modificano nelle impostazioni energetiche.",open_energy_settings:"Impostazioni energetiche",role_import:"Prelievo dalla rete",role_export:"Immissione in rete",role_production:"Produzione solare",role_discharge:"Scarica batteria",role_charge:"Carica batteria",role_from_grid:"Carica della batteria dalla rete",role_from_solar:"Carica della batteria dal solare",role_to_home:"Scarica della batteria verso la casa",role_to_grid:"Scarica della batteria verso la rete",role_gas:"Gas",role_water:"Acqua",role_home:"Contatore della casa",diagram:"Flusso di energia",zoom_hint:"Zooma con la rotella o con due dita, trascina su un’area vuota per spostare.",zoom_in:"Ingrandisci",zoom_out:"Riduci",fit:"Adatta",orientation_label:"Orientamento",orientation_horizontal:"Orizzontale",orientation_vertical:"Verticale",role_battery:"Batteria",home_measured:"{power} misurati",home_stale:"{name}: dati non abbastanza recenti",home_calculated:"{power} calcolati",period_label:"Periodo",period_now:"Ora",period_today:"Oggi",period_week:"7 giorni",period_month:"30 giorni",energy_loading:"Caricamento dei consumi …",detail_energy:"Energia nel periodo",devices_hint:"Trascina un dispositivo su un altro per includerlo lì, oppure usa il menu ⋮.",home:"Casa",untracked:"Consumo non monitorato",untracked_without_one:"senza {name}",untracked_without_many:"senza {count} dispositivi",untracked_missing_title:"Senza valore: {names}",free_sensors:"Sensori liberi",free_collapse:"Comprimi i sensori liberi",free_expand:"Mostra i sensori liberi",free_sensors_hint:"Contatori di energia che non sono ancora nella dashboard energia.",free_contained:"Contenuti nei contatori",free_contained_hint:"Questi sensori fanno già parte di un contatore delle tue impostazioni energia. Controllalo prima di aggiungerne uno.",free_contained_in:"Fa parte di {meter}",search:"Cerca",no_candidates:"Nessun sensore di energia libero.",add:"Aggiungi",add_title:"Aggiungi {name} sotto …",with_power:"Sensore di potenza: {entity}",actions:"Azioni per {name}",move:"Sposta in …",move_title:"Sposta {name} in …",top_level:"Livello superiore (Casa)",no_targets:"Non c’è un altro posto per questo dispositivo.",rename:"Rinomina …",rename_title:"Rinomina {name}",replace_with:"Sostituisci con …",replace_title:"Sostituisci {name} con …",replace_hint:"Riprende posto, dispositivi figli, gruppo e il nome che hai impostato.",replace_none:"Nessun sensore libero",name_label:"Nome",name_hint:"Lascia vuoto per usare il nome dell’entità.",remove:"Rimuovi dalla dashboard energia",use_as_home_meter:"Usa come contatore della casa",remove_hint:"I suoi dispositivi figli salgono di un livello.",cancel:"Annulla",ok:"OK",close:"Chiudi",news_title:"Novità in {version}:",news_text:"Il consumo non monitorato conta anche quando un dispositivo non è disponibile.",news_details:"Dettagli",details:"Dettagli",select_hint:"Seleziona un dispositivo per vederne i dettagli.",detail_statistic:"Statistica",detail_power_sensor:"Sensore di potenza",detail_device:"Dispositivo",detail_area:"Area",detail_power:"Potenza attuale",detail_untracked:"Non monitorato dai dispositivi figli",detail_issues:"Problemi",none:"–",change_one:"1 modifica",change_other:"{count} modifiche",discard:"Scarta",save:"Salva",confirm_title:"Salvare le modifiche?",confirm_errors:"Risolvi prima questi problemi:",confirm_kept:"Questi problemi erano già nelle tue impostazioni energetiche. Restano come sono e non impediscono il salvataggio:",confirm_kept_rejected:"Questi problemi erano già nelle tue impostazioni energetiche:",confirm_warnings:"Da notare:",checking:"Verifica …",saving:"Salvataggio …",saved:"Salvato. È stato creato un backup delle impostazioni precedenti.",nothing_to_save:"Non è cambiato nulla.",diff_added:"{name} aggiunto",diff_added_under:"{name} aggiunto sotto {to}",diff_removed:"{name} rimosso",diff_moved:"{name} spostato sotto {to}",diff_moved_top:"{name} spostato al livello superiore",diff_renamed:"{name} rinominato in «{to}»",diff_renamed_reset:"{name} usa di nuovo il nome dell’entità",diff_rate:"Sensore di potenza di {name} modificato",issue_cycle:"Fa parte di un ciclo di dispositivi",issue_self_parent:"Incluso in sé stesso",issue_duplicate:"Presente più volte",issue_missing_parent:"Il suo dispositivo a monte non è nella dashboard energia",issue_source_and_device:"Usato anche come fonte",issue_statistic_missing:"Statistica non trovata",issue_not_energy_unit:"L’unità {unit} non è un’unità di energia",issue_children_exceed_parent:"I suoi dispositivi figli consumano più di lui",issue_devices_exceed_home:"I dispositivi consumano più della casa",issue_counted_twice:"Conteggiato anche nel contatore di un altro dispositivo, ma non è posto sotto di esso",issue_counted_twice_in:"Già conteggiato in {meter}, ma non è posto sotto di esso",ha_reports:"Segnalazioni di Home Assistant",coverage_toggle:"Copertura",types_toggle:"Segna gli aiutanti",type_sensor:"Sensore",type_helper:"Aiutante",type_helper_kind:"Aiutante: {kind}",type_integral:"integrale",type_group:"gruppo",type_template:"template",type_utility_meter:"contatore di consumo",type_external:"Statistica esterna",detail_type:"Tipo",coverage_percent:"{percent}% coperto dai dispositivi",coverage_over:"oltre il 100% coperto dai dispositivi",coverage_below_one:"< 1% coperto dai dispositivi",suggestion_text:"Suggerimento: incluso in {parent}",suggestion_apply:"Applica",suggestion_ignore:"Ignora",suggestion_apply_all:"Applica tutti i suggerimenti",suggestion_show_ignored:"Mostra di nuovo i suggerimenti ignorati",export_image:"Salva come immagine",export_title:"Salva il diagramma come immagine",export_hide_names:"Nascondi i nomi",export_hide_hint:"I dispositivi diventano Dispositivo 1, 2, …; aree e nomi dei sensori vengono omessi.",export_save:"Salva",export_device:"Dispositivo {n}",export_footer:"Energy Flow Mapper · {tab} · {period} · {time}",export_draft:"Bozza, non salvata",export_failed:"Impossibile creare l'immagine.",backups_title:"Backup",backups_empty:"Ancora nessun backup. Ne viene creato uno prima di ogni salvataggio.",backup_by:"di {user}",restore:"Ripristina",restore_confirm:"Ripristinare il backup del {date}? Le impostazioni attuali vengono salvate prima.",undo_confirm:"Ripristinare le impostazioni di prima dell’ultimo salvataggio ({date})? Le impostazioni attuali vengono salvate prima.",draft_lost:"Le modifiche non salvate andranno perse.",restored:"Backup ripristinato.",summary_added:"{count} aggiunti",summary_removed:"{count} rimossi",summary_moved:"{count} spostati",summary_renamed:"{count} rinominati",summary_rate:"{count} con nuovo sensore di potenza o di portata",summary_restored:"Backup ripristinato",error_conflict:"Le impostazioni energetiche o i gruppi sono stati modificati altrove nel frattempo. Sono stati ricaricati; controlla le modifiche e salva di nuovo.",error_not_loaded:"Energy Flow Mapper non è caricato.",error_unsupported_energy_api:"Le impostazioni energetiche di questa versione di Home Assistant non sono supportate. L’editor è disattivato per proteggere le tue impostazioni.",assign_title:"Assegna: {role}",assign_hint:"Scegli un contatore di energia libero.",battery_title:"Batteria: contatore di carica",battery_hint:"{name} misura la scarica. Scegli il contatore che misura la carica.",source_assign:"Assegna sensore …",source_replace:"Sostituisci sensore …",source_remove:"Rimuovi come fonte",power_only:"Solo potenza",power_only_hint:"Questi sensori di potenza non hanno un contatore di energia. «Crea contatore» aggiunge subito un aiutante integrale; resta anche senza Energy Flow Mapper.",create_meter:"Crea contatore",create_meter_title:"Creare un contatore di energia per {name}?",create_meter_text:"L’aiutante «{helper}» viene creato subito in Impostazioni → Aiutanti. È un normale aiutante di Home Assistant e resta anche se rimuovi Energy Flow Mapper. Il suo contatore viene poi aggiunto alla tua bozza.",creating:"Creazione …",meter_created:"Contatore «{name}» creato e aggiunto alla bozza.",energy_suffix:"Energia",external_statistic:"Statistica esterna",created_by:"Creato da Energy Flow Mapper",detail_helper:"Aiutante",diff_source_added:"{name} assegnato come {role}",diff_source_removed:"{name} rimosso come {role}",summary_source_added:"{count} assegnati come fonte",summary_source_removed:"{count} rimossi come fonte",diff_source_rate:"Sensore di potenza di {name} ({role}) modificato",diff_source_rate_flow:"Sensore di portata di {name} ({role}) modificato",summary_source_rate:"{count} fonti con nuovo sensore di potenza o di portata",issue_duplicate_source:"Usato da più fonti",error_unknown_source:"Questo sensore non è una fonte nella dashboard energia.",error_invalid_power_config:"Questo sensore di potenza non è adatto a questa fonte.",error_home_exists:"C’è già un contatore della casa.",error_home_not_supported:"Questa versione di Home Assistant non ha il contatore della casa; serve la 2026.11 o successiva.",error_not_a_power_candidate:"Questo sensore non è un sensore di potenza o di portata senza contatore.",error_integral_failed:"Non è stato possibile creare l’helper del contatore.",confirm_rejected:"Home Assistant non accetta queste impostazioni:",source_last_meter:"È l’ultimo contatore di questo allacciamento alla rete. Rimuoverlo rimuove l’allacciamento con i suoi prezzi.",error_invalid_changes:"La bozza contiene errori e non è stata salvata.",error_restore_invalid:"Questo backup non può essere ripristinato: insieme alle impostazioni energetiche attuali causerebbe errori ({issues}). Non è stato modificato nulla.",error_device_exists:"Questo dispositivo è già nella dashboard energia.",error_unknown_device:"Un dispositivo della tua bozza non è più nella dashboard energia. Annulla la bozza e riprova.",error_unknown_change:"Questa modifica non è supportata.",error_backup_not_found:"Questo backup non esiste più.",error_rejected_by_home_assistant:"Home Assistant ha rifiutato le impostazioni: {error}",backups_hint:"Conservati nella cartella di configurazione di Home Assistant, quindi fanno parte di ogni backup di Home Assistant. Esporta un file per tenerne una copia altrove.",export_current:"Esporta impostazioni attuali",import_file:"Importa da file …",export:"Esporta",import_title:"Importa {file}",import:"Importa",import_unchanged:"Questo file contiene le tue impostazioni attuali. Non c’è nulla da importare.",import_invalid_file:"Impossibile leggere questo file. Scegli un file esportato da Energy Flow Mapper.",imported:"Importato. Le impostazioni precedenti sono state salvate.",summary_imported:"File importato",error_invalid_import:"Questo file non è un’esportazione di Energy Flow Mapper.",error_unknown:"Errore: {message}",tabs_label:"Parte della dashboard energia",tab_electricity:"Elettricità",tab_gas:"Gas",diagram_gas:"Contatori del gas",free_sensors_hint_gas:"Contatori del gas che non sono ancora nella dashboard energia.",no_candidates_gas:"Nessun contatore del gas libero.",assign_hint_gas:"Scegli un contatore del gas libero.",tab_water:"Acqua",diagram_water:"Flusso d’acqua",free_sensors_hint_water:"Contatori d’acqua che non sono ancora nella dashboard energia.",no_candidates_water:"Nessun contatore d’acqua libero.",assign_hint_water:"Scegli un contatore d’acqua libero.",with_flow:"Sensore di portata: {entity}",detail_flow_sensor:"Sensore di portata",detail_flow:"Portata attuale",detail_volume:"Acqua nel periodo",issue_not_water_unit:"L’unità {unit} non è un’unità d’acqua",diff_water:"Acqua: {text}",diff_rate_water:"Sensore di portata di {name} modificato",undo_change:"Annulla modifica",undo_change_hint:"Annulla l’ultima modifica della bozza (Ctrl+Z)",draft_restored:"Le modifiche non salvate sono state ripristinate.",draft_outdated:"Le modifiche non salvate non possono essere ripristinate, perché nel frattempo le impostazioni energetiche sono cambiate.",blocked_one:"1 problema impedisce il salvataggio",blocked_other:"{count} problemi impediscono il salvataggio",blocked_hint:"Fai clic su Salva per vedere i problemi.",show_block:"Mostra",change_undone:"Ultima modifica annullata.",flow_only:"Solo portata",flow_only_hint:"Questi sensori di portata non hanno un contatore d’acqua. «Crea contatore» aggiunge subito un helper integrale; resta anche senza Energy Flow Mapper.",create_water_meter_title:"Creare un contatore d’acqua per {name}?",create_water_meter_text:"L’helper «{helper}» viene creato subito in Impostazioni → Helper. Somma la portata in acqua (L/min in litri, m³/h in m³) e viene mostrato come acqua. È un normale helper di Home Assistant e resta anche se rimuovi Energy Flow Mapper. Il suo contatore viene poi aggiunto alla tua bozza.",water_suffix:"Acqua",free_sensors_hint_gas_sources:"Contatori del gas che non sono ancora nella dashboard energia. I dispositivi a gas esistono da Home Assistant 2026.12; prima ci sono solo contatori del gas.",diagram_gas_flow:"Flusso del gas",detail_volume_gas:"Gas nel periodo",issue_not_gas_unit:"L’unità {unit} non è un’unità di gas",diff_gas:"Gas: {text}",flow_only_hint_gas:"Questi sensori di portata non hanno un contatore del gas. «Crea contatore» aggiunge subito un helper integrale; resta anche senza Energy Flow Mapper.",create_gas_meter_title:"Creare un contatore del gas per {name}?",create_gas_meter_text:"L’helper «{helper}» viene creato subito in Impostazioni → Helper. Somma la portata in gas (m³/h in m³) e viene mostrato come gas. È un normale helper di Home Assistant e resta anche se rimuovi Energy Flow Mapper. Il suo contatore viene poi aggiunto alla tua bozza.",gas_suffix:"Gas",sum_rate_source_gas:"Nessuna somma di portata: la portata di una fonte di gas non si può aggiungere a una somma di portata.",error_gas_devices_not_supported:"Questa versione di Home Assistant non ha dispositivi a gas; serve la 2026.12 o successiva.",find_device:"Cerca dispositivo",find_none:"Nessun risultato",find_count:"{index} di {count}",find_next:"Avanti",card_empty:"Ancora nessun dispositivo nella dashboard energia.",card_root_missing:"Questo dispositivo non è più nella dashboard energia. Scegline un altro nelle impostazioni della scheda.",card_root_group_missing:"Questo gruppo non esiste più. Scegli un altro punto di partenza nelle impostazioni della scheda.",card_root_all:"Tutta la casa",card_root_group:"Gruppo: {name}",card_root_group_in:"Gruppo: {name} (in {parent})",card_stale:"Aggiornamento non riuscito, vengono mostrati gli ultimi valori.",card_field_title:"Titolo (vuoto: nessun titolo)",card_field_kind:"Mostra",card_field_root:"Punto di partenza",card_field_show_sources:"Mostra le fonti",card_field_show_untracked:"Mostra il consumo non monitorato",card_field_show_coverage:"Mostra quanto coprono i dispositivi",card_field_show_types:"Segna aiutanti e statistiche esterne",card_colors:"Colori",card_source_colors:"Colori delle fonti",card_color_devices:"Dispositivi",card_color_groups:"Gruppi",card_color_background:"Sfondo dei blocchi",card_color_border:"Bordo dei blocchi",card_color_text:"Testo",select_mode:"Seleziona",select_done:"Fine",select_mode_hint:"Tocca i blocchi per selezionarli e raggrupparli. Funziona anche Ctrl+clic.",selected_count:"{count} selezionati",group_selection:"Raggruppa",clear_selection:"Annulla selezione",group_parents_hint:"Solo dispositivi con lo stesso genitore",group_name_title:"Dai un nome al nuovo gruppo",group_devices_one:"1 dispositivo",group_devices_other:"{count} dispositivi",group_actions:"Azioni per il gruppo {name}",diff_group_created:"Gruppo «{name}» creato ({devices})",diff_group_renamed:"Gruppo «{from}» rinominato in «{to}»",diff_group_dissolved:"Gruppo «{name}» sciolto",diff_group_changed:"Gruppo «{name}» modificato ({devices})",summary_group_created:"{count} gruppi creati",summary_group_renamed:"{count} gruppi rinominati",summary_group_dissolved:"{count} gruppi sciolti",summary_group_changed:"{count} gruppi modificati",export_group:"Gruppo {n}",error_unknown_group:"{stat} non è un gruppo.",error_group_parents_differ:"{stat} non si trova sotto lo stesso dispositivo di questo gruppo.",error_group_loop:"Un gruppo non può essere spostato in se stesso né sotto uno dei suoi dispositivi ({stat}).",error_group_name_empty:"Un gruppo ha bisogno di un nome.",error_group_name_taken:"Qui esiste già un gruppo chiamato {stat}.",error_group_exists:"Il gruppo {stat} esiste già.",group_dissolve:"Sciogli il gruppo",suggest_groups:"Suggerisci gruppi dalle aree",suggest_groups_none:"Nessun gruppo da suggerire: non ci sono due dispositivi non raggruppati sotto lo stesso genitore nella stessa area.",sum_create:"Crea contatore somma",sum_create_button:"Crea",sum_members:"Sensori nella somma",sum_fixed_hint:"Tutti i dispositivi del gruppo sono nella somma; puoi aggiungere altri sensori.",sum_add:"Aggiungi sensore",sum_remove:"Rimuovi {name} dalla somma",sum_no_sensors:"Non si può aggiungere nessun altro sensore.",sum_blocked:"I sensori segnalati non possono essere sommati, quindi il contatore somma non può essere creato.",sum_text:"L’aiutante «{helper}» viene creato subito in Impostazioni → Aiutanti e somma questi sensori. È un normale aiutante di Home Assistant e resta anche se annulli la modifica o rimuovi Energy Flow Mapper. Il suo contatore viene poi aggiunto alla tua bozza; tutti i dispositivi della somma passano sotto di esso, le fonti restano fonti.",sum_text_replace:"L’aiutante «{helper}» viene creato subito in Impostazioni → Aiutanti e somma questi sensori. È un normale aiutante di Home Assistant e resta anche se annulli la modifica o rimuovi Energy Flow Mapper. Il suo contatore prende poi il posto di {name} nella tua bozza, con i suoi figli; le fonti restano fonti.",sum_rate_hint:"Ogni contatore della somma ha un sensore di potenza, quindi un secondo aiutante «{helper}» ne somma la potenza.",sum_rate_hint_water:"Ogni contatore della somma ha un sensore di portata, quindi un secondo aiutante «{helper}» ne somma la portata.",sum_rate_missing:"Nessuna somma di potenza, perché questi non hanno un sensore di potenza: {names}.",sum_rate_missing_water:"Nessuna somma di portata, perché questi non hanno un sensore di portata: {names}.",sum_rate_source_sign:"Nessuna somma di potenza: la potenza di rete e batteria non si può sommare, perché il suo segno dipende dalla direzione.",sum_rate_source_water:"Nessuna somma di portata: la portata di una fonte d’acqua non si può aggiungere a una somma di portata.",sum_replace:"Sostituisci {name}",sum_replace_reason:"Fa già parte della somma; sotto il nuovo contatore verrebbe contato due volte.",sum_created:"Contatore somma «{name}» creato e aggiunto alla bozza.",sum_solar_use_setup:"Un contatore somma con un impianto solare richiede la configurazione guidata «Il solare immette qui…»: solo lei verifica come conta il contatore del tuo circuito, così niente viene contato due volte o in modo sbagliato. Perciò questa somma non viene creata.",sum_member_unchecked:"Non verificato: troppe poche statistiche per capire se riparte da 0",sum_periodic_solar:"Per un impianto solare in un circuito, «Il solare immette qui…» crea invece il contatore lordo.",sum_periodic_way:"Cosa fare: usa invece il sensore del totale complessivo del dispositivo, oppure crea un contatore dal suo sensore di potenza (un aiutante integrale in Impostazioni → Dispositivi e servizi → Aiutanti).",sum_mixed_total:"Un contatore total (un contatore lordo o netto, che può anche scendere) non può essere sommato a contatori che salgono soltanto (total_increasing): Home Assistant non accetterebbe la somma come contatore. Tieni invece questi dispositivi separati nell’albero.",sum_state_class_list:"Classi di stato: {list}.",sum_solar_save_first:"{names}: un impianto solare è stato modificato solo nella tua bozza (aggiunto, rimosso o con un altro sensore di potenza). Salva prima, poi crea la somma.",sum_solar_no_device:"La somma non ha alcun dispositivo in cui l’impianto solare possa immettere. Rimuovi l’impianto solare dalla somma.",sum_solar_is:"Un impianto solare o una sua parte: {names}.",sum_solar_open_setup:"Configura il solare per {name}",sum_solar_one_device:"La configurazione crea il contatore lordo del dispositivo in cui l’impianto solare immette; resta poi un dispositivo a sé. Somma gli altri dispositivi senza l’impianto solare.",sum_solar_holders:"Contengono già un impianto solare: {names}. Se uno di essi è già un contatore lordo (consumo con il proprio impianto solare), segnalo qui sotto; altrimenti rimuovilo dalla somma.",sum_solar_holders_group:"Contengono già un impianto solare: {names}. Se uno di essi è già un contatore lordo (consumo con il proprio impianto solare), segnalo qui sotto; altrimenti toglilo prima dal gruppo: ogni dispositivo di un gruppo fa parte della sua somma.",sum_solar_no_device_group:"La somma non ha alcun dispositivo in cui l’impianto solare possa immettere. Togli prima l’impianto solare dal gruppo: ogni dispositivo di un gruppo fa parte della sua somma.",sum_solar_one_device_group:"La configurazione crea il contatore lordo del dispositivo in cui l’impianto solare immette; resta poi un dispositivo a sé. Togli prima l’impianto solare dal gruppo, poi somma il gruppo.",sum_solar_group_move:"Togli prima l’impianto solare dal gruppo: ogni dispositivo di un gruppo fa parte della sua somma.",sum_gross_ok:"{name} è già un contatore lordo (consumo con solare) – somma comunque",sum_periodic:"Questi contatori ripartono da 0 di tanto in tanto (per esempio ogni giorno), quindi la somma non può essere creata: con loro scenderebbe a ogni loro azzeramento e Home Assistant conterebbe di nuovo l’intera somma. Rimuovili dalla somma.",sum_periodic_member:"{name}: {evidence}",sum_check_unknown:"Non verificato: non è stato possibile verificare se un contatore riparte da 0 ogni giorno (il registratore non ha risposto). Puoi comunque creare la somma.",sum_check_retry:"Verifica di nuovo",sum_checking:"Verifica in corso: un contatore riparte da 0 ogni giorno? …",sum_need_name:"Dai un nome all’aiutante.",sum_need_member:"Aggiungi almeno un sensore.",evidence_utility_meter:"un aiutante contatore di consumo che si azzera a ciclo",evidence_last_reset:"il suo orario di inizio (last_reset) cambia",evidence_drop:"è sceso il {date} alle {time} da {before} a {after}",evidence_statistics:"le sue statistiche mostrano che riparte da 0",sum_reason_external:"Statistica esterna: un aiutante non può sommarla",sum_reason_not_sensor:"Non è un sensore",sum_reason_unavailable:"Non trovato in Home Assistant",sum_reason_device_class:"La classe di dispositivo non è {device_class}",sum_reason_state_class:"La classe di stato non è total o total_increasing",power_suffix:"Potenza",flow_suffix:"Portata",error_sum_not_possible:"{entity} non può essere sommato: deve essere un sensore con la classe di dispositivo corretta e la classe di stato total o total_increasing.",error_sum_state_classes_differ:"I sensori non hanno tutti la stessa classe di stato (total o total_increasing); la loro somma non sarebbe quindi accettata come contatore.",error_sum_failed:"Non è stato possibile creare il contatore somma.",error_sum_member_rest:"{entity} è il consumo non monitorato di un dispositivo (un dispositivo resto). Non può far parte di una somma: la somma conterebbe sé stessa.",error_sum_with_solar:"{entity} è un contatore solare o ne contiene uno. Un contatore somma con un impianto solare richiede invece la configurazione guidata «Il solare immette qui…».",error_template_failed:"Non è stato possibile creare l’helper template del contatore.",error_returned_disabled:"Il sensore dell’energia immessa {entity_id} è disattivato. Attivalo prima nelle impostazioni della sua entità in Home Assistant.",error_daily_without_power:"{entity_id} riparte da 0 ogni giorno, quindi solo «Dalla potenza» potrebbe costruire il contatore lordo, e servono un sensore di potenza per il circuito e uno per il solare.",error_solar_already_in_meter:"{entity_id} somma già l’impianto solare, quindi un contatore lordo lo conterebbe due volte. Usalo così com’è, oppure togli prima l’impianto solare dalla somma.",error_unsupported_input:"{entity_id} non può essere usato nel contatore lordo: deve essere un sensore con un’unità di energia o di potenza.",error_daily_check_failed:"Non è stato possibile verificare se i contatori di {entity_id} ripartono da 0 ogni giorno: il registratore non ha risposto in tempo. Riprova tra un momento.",error_input_not_ready:"{entity_id} al momento non ha un valore, quindi non è possibile fissare il valore iniziale del contatore lordo. Riprova quando indica un valore.",discard_title:"Scartare la bozza?",discard_confirm:"Tutte le {count} modifiche della bozza andranno perse. Non si può annullare.",tools:"Strumenti",help:"Aiuto",sum_name_exists:"Esiste già un’entità chiamata «{name}». Il nuovo aiutante avrebbe lo stesso nome; scegline un altro per distinguerli.",power_sensor:"Sensore di potenza …",flow_sensor:"Sensore di portata …",power_variant_single:"Standard",power_variant_inverted:"Invertito",power_variant_two:"Due sensori",power_none:"Nessuno",power_same_device:"Stesso dispositivo",power_sensor_label:"Sensore di potenza",flow_sensor_label:"Sensore di portata",power_variant_single_grid:"Un sensore: positivo durante il prelievo dalla rete, negativo durante l’immissione.",power_variant_inverted_grid:"Un sensore con segno opposto: positivo durante l’immissione, negativo durante il prelievo dalla rete.",power_variant_two_grid:"Un sensore per la potenza importata e uno per quella esportata, entrambi positivi.",power_variant_single_battery:"Un sensore: positivo in scarica, negativo in carica.",power_variant_inverted_battery:"Un sensore con segno opposto: positivo in carica, negativo in scarica.",power_variant_two_battery:"Un sensore per la potenza di scarica e uno per quella di carica, entrambi positivi.",hints:"Indicazioni",hint_returned_energy:"Il suo dispositivo conta anche l’energia immessa ({entity}). Se un impianto solare immette in questo circuito, questo contatore vede solo ciò che il circuito preleva dalla casa, non ciò che l’impianto solare vi produce.",hint_returned_energy_disabled:"Il suo dispositivo ha anche un sensore dell’energia immessa ({entity}), che è disattivato, e questo circuito ha immesso energia di recente (la sua potenza è scesa sotto 0). Se un impianto solare immette in questo circuito, questo contatore vede solo ciò che il circuito preleva dalla casa, non ciò che l’impianto solare vi produce.",hint_daily_in_sum:"Questa somma mescola contatori che ripartono da 0 ogni giorno con contatori che non lo fanno: {names}. La somma allora scende una volta al giorno, e Home Assistant conta di nuovo l’intera somma. Nell’aiutante usa invece un contatore che non si azzera (per un impianto solare, un integrale della sua potenza).",hint_power_available:"Il suo dispositivo ha un sensore di potenza non impostato: {entity}.",hint_flow_available:"Il suo dispositivo ha un sensore di portata non impostato: {entity}.",hint_set_power:"Imposta sensore di potenza",hint_set_flow:"Imposta sensore di portata",hint_open_helper:"Apri impostazioni dell’aiutante",hint_dismiss:"Nascondi",hint_dismiss_title:"Nascondi questa indicazione per sempre. «Mostra di nuovo i suggerimenti ignorati» la riporta.",hint_dismiss_event_title:"Nascondi questa indicazione solo per questo evento. Uno nuovo viene mostrato di nuovo.",hint_children_solar:"Forse un impianto solare immette in questo circuito: al suo contatore manca allora ciò che l’impianto vi produce, e i dispositivi figli sembrano consumare di più.",hint_readme:"Maggiori dettagli nel README",hint_show_sensor:"Mostra sensore",hint_minutes:"{count} min",hint_hours:"{count} h",hint_gross_off_down:"{meter} è sceso di {drop} nell’ora dalle {time} del {date}.",hint_gross_off_down_power:"{meter} è sceso di {drop} nell’ora dalle {time} del {date}; la sua potenza lorda dava {power}.",hint_gross_off_less:"{meter} ha contato {change} nell’ora dalle {time} del {date}, nettamente meno di quanto dava la sua potenza lorda ({power}).",hint_gross_off_more:"{meter} ha contato {change} nell’ora dalle {time} del {date}, nettamente più di quanto dava la sua potenza lorda ({power}).",hint_gross_off_counted:"{meter} ha contato {change} nell’ora dalle {time} del {date}.",hint_gross_off_input:"Il contatore {input} è stato probabilmente azzerato o sostituito: è sceso a meno della metà in quell’ora, e il contatore lordo mantiene questo salto. Puoi togliere questo salto dalle statistiche in Strumenti per sviluppatori → Statistiche (vedi il README).",hint_gross_off_input_net:"Il contatore {input} è stato probabilmente azzerato o sostituito: è sceso a meno della metà in quell’ora, e il contatore lordo mantiene questo salto. Un contatore che conta in entrambe le direzioni scende anche mentre il circuito immette, ma raramente così tanto. Puoi togliere questo salto dalle statistiche in Strumenti per sviluppatori → Statistiche (vedi il README).",hint_gross_off_solar_term:"Il suo aiutante per l’energia del solare ha contato nettamente meno del solare stesso in quell’ora: la potenza del solare non aveva un valore (sconosciuta, o non disponibile per più di 10 minuti), oppure Home Assistant non era in funzione. Quell’energia solare manca nel contatore lordo; non c’è niente da correggere.",hint_gross_off_sign:"Il contatore conta con contatori di energia, quindi probabilmente è giusto; a differire è la sua potenza lorda. O il suo segno è sbagliato, oppure il contatore è rimasto fermo per un po’ e poi ha recuperato: un tale salto unico lascia l’indicazione da solo dopo 7 giorni. Se la potenza lorda ha il segno sbagliato, imposta il sensore di potenza del dispositivo su «Nessuno»: il contatore continua a contare, sparisce solo il suo valore attuale. Dopo il salvataggio l’indicazione sparisce.",hint_gross_off_sign_power:"Questo contatore lordo conta la sua potenza lorda, e quella potenza è scesa sotto 0. Se la potenza del circuito ha il segno sbagliato, anche il contatore conta male: crea di nuovo il contatore lordo con la potenza del circuito invertita. Se una batteria o altro immette nel circuito, non c’è soluzione: un contatore lordo non può contarlo.",hint_gross_off_below_zero:"Un contatore lordo di consumo non deve scendere sotto 0. O nel circuito immette qualcos’altro oltre al solare (una batteria, un secondo inverter), oppure i suoi ingressi sono scambiati (prelievo e immissione invertiti, o un contatore netto che conta al contrario). Crea di nuovo il contatore lordo con il metodo giusto. Un contatore lordo non può contare una batteria che immette: rimetti allora il contatore proprio del circuito con ⋮ → «Sostituisci con …».",hint_gross_off_unclear:"Le statistiche non mostrano perché.",hint_gross_unknown:"{meter} non ha avuto un valore per {length} dalle {time} del {date}.",hint_gross_unknown_power:"{meter} non ha potuto contare per {length} dalle {time} del {date}.",hint_gross_unknown_input:"Neanche {input} aveva un valore in quel periodo, e il contatore lordo ha bisogno di tutti i suoi sensori. Controlla quel sensore.",hint_gross_unknown_inputs:"Il contatore lordo ha bisogno di tutti i suoi sensori; controlla quelli di cui è fatto.",hint_solar_term_short:"Il {date}, l’aiutante {term} ha contato {term_energy} dell’energia di questo solare, nettamente meno del solare stesso ({source_energy}). La potenza del solare non aveva un valore (sconosciuta, o non disponibile per più di 10 minuti), oppure Home Assistant non era in funzione; ai contatori lordi che usano l’aiutante manca quell’energia. Non c’è niente da correggere; se succede spesso, controlla il sensore di potenza del solare.",hint_solar_term_high:"Il {date}, l’aiutante {term} ha contato {term_energy} dell’energia di questo solare, nettamente più del solare stesso ({source_energy}). Forse la potenza del solare mantiene un valore mentre non si produce nulla (un valore bloccato durante la notte), forse misura altro (il lato in corrente continua o della batteria), oppure il contatore di energia del solare registra una parte della giornata in ritardo, dopo mezzanotte. Controlla il sensore di potenza del solare.",solar_setup:"Il solare immette qui…",solar_setup_title:"Il solare immette in {name}",solar_setup_intro:"L’impianto solare immette in questo circuito, e i dispositivi collegati ne consumano l’energia prima che raggiunga il contatore. Il contatore mostra quindi meno di quanto consumano, o diventa persino negativo. La configurazione crea un contatore lordo: ciò che i dispositivi di questo circuito consumano davvero.",solar_setup_no_solar:"La configurazione richiede una fonte solare nella dashboard energia. Aggiungine prima una, poi riavvia la configurazione.",solar_setup_source:"Impianto solare",solar_setup_set_solar_power:"Imposta sensore di potenza del solare",solar_setup_open_settings:"Apri le sue impostazioni",solar_setup_preview:"Cosa viene creato",solar_setup_energy:"Un aiutante modello per l’energia lorda, {formula}:",solar_setup_offset:"I {offset} kWh vengono aggiunti perché il contatore lordo parta sopra 0: le impostazioni dell’energia di Home Assistant segnalano un contatore il cui stato è sotto 0. Non cambiano ciò che conta.",solar_setup_power:"Un aiutante modello per la potenza lorda, {formula}:",solar_setup_text:"Gli aiutanti vengono creati subito in Impostazioni → Aiutanti. Sono normali aiutanti di Home Assistant e restano anche se annulli la modifica o rimuovi Energy Flow Mapper. Il contatore lordo prende poi il posto di {name} nella tua bozza, con i suoi dispositivi figli e il suo gruppo, e il nome che hai dato a {name}, se presente. Riceve la potenza lorda come sensore di potenza. Salva come al solito.",solar_setup_text_no_power:"Gli aiutanti vengono creati subito in Impostazioni → Aiutanti. Sono normali aiutanti di Home Assistant e restano anche se annulli la modifica o rimuovi Energy Flow Mapper. Il contatore lordo prende poi il posto di {name} nella tua bozza, con i suoi dispositivi figli e il suo gruppo, e il nome che hai dato a {name}, se presente. Salva come al solito.",solar_setup_button:"Configura",solar_setup_done:"Contatore lordo «{name}» creato; prende il posto di {old} nella bozza.",solar_setup_created_only:"Contatore lordo «{name}» creato. Non ha potuto prendere il posto di {old} nella bozza; mettilo al suo posto con «Sostituisci con …».",solar_gross_name:"{name} lordo",solar_gross_power_name:"{name} potenza lorda",solar_setup_method:"Come va costruito il contatore lordo?",solar_method_em:"Contatore EM: lordo = prelievo − immissione + solare",solar_method_em_hint:"Per un contatore che conta separatamente prelievo e immissione del circuito, come uno Shelly Pro EM.",solar_method_plug:"Presa o interruttore: lordo = energia − 2 × immissione + solare",solar_method_plug_hint:"Per una presa o un interruttore Shelly la cui «Energia» conta in entrambe le direzioni.",solar_method_net:"Contatore netto: lordo = contatore + solare",solar_method_net_hint:"Per un contatore che conta all’indietro mentre il circuito immette.",solar_method_power:"Dalla potenza: lordo = integrale di (potenza del circuito + potenza solare)",solar_method_power_hint:"Corretto per ogni dispositivo la cui potenza del circuito ha un segno; l’energia è una stima dalla potenza.",solar_method_suggested:"Suggerito",reason_rule_shelly_em:"adatto al tuo dispositivo ({device})",reason_rule_shelly_plug:"adatto al tuo dispositivo ({device}): la sua «Energia» conta in entrambe le direzioni",reason_rule_shelly_consumed:"adatto al tuo dispositivo ({device}): «Energia consumata» conta solo il prelievo",reason_rule_net_negative:"adatto al tuo contatore: è sceso sotto 0 negli ultimi giorni",reason_power_signed:"verificato: la sua potenza è scesa sotto 0 negli ultimi giorni, quindi ha un segno",reason_unverified_against_rule:"non verificato – non è la regola del tuo dispositivo, o non il sensore dell’energia immessa di cui si fida; sceglilo solo se sai che il tuo contatore conta così",reason_unverified_may_reset:"non verificato – questo contatore forse riparte da 0 dopo un’interruzione di corrente",reason_unverified_net:"non verificato – sceglilo solo se il tuo contatore conta all’indietro durante l’immissione; negli ultimi giorni non è mai sceso sotto 0",reason_unverified_no_data:"non verificato – un suo contatore non ha statistiche negli ultimi giorni; indica qui sotto se riparte da 0 ogni giorno",reason_unverified_power_unsigned:"non verificato – il circuito non ha mai immesso negli ultimi giorni, quindi non è chiaro se la sua potenza ha un segno",reason_net_needs_signed_meter:"non offerto – il contatore conta solo in salita (total increasing), quindi Home Assistant leggerebbe ogni calo come un azzeramento",reason_no_returned_sensor:"non offerto – il suo dispositivo non ha un sensore dell’energia immessa",reason_daily_input:"non offerto – un suo contatore riparte da 0 ogni giorno",reason_unsupported_input:"non offerto – un suo contatore non ha un’unità di energia leggibile",reason_no_power:"non offerto – servono un sensore di potenza per il circuito e uno per il solare",reason_unusable_power:"non offerto – il sensore di potenza del circuito è disattivato o non ha un’unità di potenza leggibile",solar_setup_drawn:"Contatore del prelievo del circuito",solar_setup_returned:"Sensore dell’energia immessa",solar_setup_choose:"Scegli …",solar_setup_disabled_option:"{entity} (disattivato in Home Assistant)",solar_setup_disabled_sensor:"{entity} è disattivato in Home Assistant. La configurazione non lo attiva al posto tuo.",solar_setup_inputs:"Contatori e loro statistiche",solar_setup_daily:"Riparte da 0 ogni giorno (periodico)",solar_setup_lifetime:"Continua a contare (non riparte mai da 0)",solar_setup_daily_locked:"Fisso: {evidence}.",solar_setup_daily_hint:"Preselezionato dalle statistiche; cambialo se lo sai meglio.",evidence_lifetime:"è salito negli ultimi giorni senza ripartire da 0",evidence_no_data:"nessuna statistica negli ultimi giorni",solar_setup_power_title:"Potenza",solar_setup_circuit_power:"Circuito: {entity} ({from})",solar_setup_solar_power:"Solare: {entity} ({from})",solar_setup_circuit_none:"Circuito: nessun sensore di potenza",solar_setup_solar_none:"Solare: nessun sensore di potenza",solar_setup_from_draft:"dalla tua bozza",solar_setup_from_saved:"salvato",solar_setup_from_paired:"trovato sul suo dispositivo",solar_setup_live:"Ora: circuito {circuit} + solare {solar} = {gross}",solar_setup_live_hint:"Verifica che corrisponda a ciò che è in funzione ora: mentre il circuito immette, la sua potenza è negativa.",solar_setup_invert:"Inverti la potenza del circuito",solar_setup_invert_hint:"Per un sensore di potenza positivo mentre il circuito immette.",solar_setup_power_history:"La nuova energia lorda parte da 0 e non ha storico; è una stima dalla potenza.",solar_setup_counter_night:"{solar} non ha un sensore di potenza, quindi il suo contatore viene usato così com’è. Di notte il contatore lordo può fermarsi, e il consumo della notte arriva allora al mattino; i totali restano corretti.",solar_setup_hold:"Finché il solare è «non disponibile», la sua ultima potenza viene mantenuta fino a 10 minuti, poi conta come 0. Uno stato «sconosciuto» e uno ripristinato dopo un riavvio contano subito come 0.",solar_setup_reuse:"Usa l’aiutante di energia solare esistente {entity}.",solar_setup_role_solar_power:"Un aiutante modello per la potenza del solare, 0 finché è spento:",solar_setup_role_solar_energy:"Un aiutante integrale per l’energia del solare, da quella potenza:",solar_setup_role_energy_power:"Un aiutante integrale per l’energia lorda, dalla potenza lorda:",solar_term_power_name:"{name} (0 se spento)",solar_setup_retry:"Riprova",solar_setup_check_again:"Verifica di nuovo",solar_setup_why_solar:"Scegli un impianto solare.",solar_setup_why_checking:"Verifica in corso …",solar_setup_why_failed:"La verifica non è riuscita; riprova.",solar_setup_why_method:"Scegli come costruire il contatore lordo.",solar_setup_why_blocked:"Risolvi prima il problema qui sopra.",solar_setup_why_names:"Dai un nome a ogni aiutante.",solar_setup_conflict:"Le tue impostazioni energia sono cambiate nel frattempo. La verifica è stata ripetuta su di esse: controllala, poi configura di nuovo.",error_solar_needs_power:"{entity_id} non ha un sensore di potenza, e il suo contatore forse riparte da 0. Questo impianto solare ha bisogno di un sensore di potenza.",error_solar_needs_data:"{entity_id} non ha un sensore di potenza, e le sue statistiche non mostrano ancora che il suo contatore non riparte mai da 0 (deve salire in due giorni). Imposta il sensore di potenza del solare, oppure aspetta un giorno o due.",error_no_safe_method:"Nessun metodo è adatto a {entity_id}: serve un sensore dell’energia immessa sul suo dispositivo, un contatore che conta all’indietro durante l’immissione, oppure sensori di potenza per il circuito e il solare.",error_not_offered:"{entity_id} non è (più) offerto qui. La verifica è stata ripetuta.",error_choose_returned:"Scegli qui sopra il sensore dell’energia immessa.",error_input_disabled:"{entity_id} è disattivato in Home Assistant. Attivalo prima nelle sue impostazioni; la configurazione non lo attiva al posto tuo.",error_values_changed:"I valori di {entity_id} sono cambiati nel frattempo, quindi il valore iniziale non è più giusto. La verifica è stata ripetuta: controllala, poi configura di nuovo.",reason_gross_power_needs_signed:"Senza potenza in tempo reale: la potenza del circuito non è mai scesa sotto 0 negli ultimi giorni, quindi il suo segno non è chiaro",solar_setup_method_gone:"Il metodo scelto non è più possibile – scegline un altro qui sopra.",solar_setup_power_refused_used:"{entity}, il sensore di potenza di {owner} nella tua bozza, è già usato altrove nella dashboard energia o è un contatore di questa configurazione, quindi la configurazione non può usarlo.",solar_setup_power_refused_not_power:"{entity}, il sensore di potenza di {owner} nella tua bozza, non è un sensore di potenza (servono la classe di dispositivo potenza e un’unità come W o kW), quindi la configurazione non può usarlo.",solar_setup_power_refused_ours:"{entity}, il sensore di potenza di {owner} nella tua bozza, è una potenza lorda creata da questa configurazione; conterebbe il solare due volte.",solar_setup_set_circuit_power:"Imposta sensore di potenza di {name}",solar_setup_why_power:"Scegli prima un altro sensore di potenza.",solar_setup_missing_power:"{name} non ha un sensore di potenza.",evidence_unchecked:"non verificato – non è stato possibile leggere le statistiche",solar_setup_daily_question:"{name}: riparte da 0 ogni giorno?",solar_term_energy_name:"{name} energia",solar_setup_power_not_kept:"La potenza attuale di {device} non viene ripresa, perché è netta. Una potenza in tempo reale non si può aggiungere dopo; se ne vuoi una, configura questo solo quando il circuito avrà immesso almeno una volta.",solar_setup_unusable_power:"{entity}, il sensore di potenza di {name}, è disattivato o non ha un’unità di potenza leggibile.",solar_block_free:"{solar}: dove immette?",solar_block_free_hint:"Trascinalo sul circuito in cui immette, oppure su Casa se immette all’allacciamento della casa.",solar_block_strip:"Un impianto solare non è ancora posizionato",solar_block_placed_title:"Trascinalo su un altro circuito per spostarlo; clicca per altro.",solar_block_placed:"{solar} è posizionato su {device}.",solar_block_removed:"{solar} non è più posizionato.",solar_place_text:"{solar} immette in {device}. Lo mostra solo il diagramma; le impostazioni energetiche non cambiano.",solar_place_move:"Per spostarlo, trascina il blocco solare su un altro circuito.",solar_place_replace_hint:"Il contatore di {device} conta l’impianto solare. Per tornare al contatore vero, sostituiscilo.",solar_place_remove:"Rimuovi posizionamento",solar_setup_place_only:"Il mio contatore conta già l’impianto solare: posizionalo solo qui",solar_setup_intro_inner:"{solar} è posizionato su {place}, sotto {name}, e resta lì. Qui si configura {name}: questo contatore misura più di quel circuito, ma gli manca comunque l’impianto solare.",solar_above_title:"Contatori sopra questo circuito",solar_above_intro:"Questi contatori misurano {name} e altro ancora. L’energia di {solar} consumata in {name} non passa mai da loro: quindi mostrano troppo poco, a meno che non la contino in altro modo. Ogni contatore spuntato viene sostituito anch’esso da un contatore lordo, nello stesso passaggio.",solar_above_live:"Ora {now} → nuovo {then}.",solar_above_used:"I dispositivi sotto consumano {used}.",solar_above_used_part:"I dispositivi sotto consumano almeno {used} (non tutti hanno un valore).",solar_above_why_fed_in:"Sicuro: negli ultimi 3 giorni la sua potenza è rimasta sotto 0 per ore con il sole. Quindi non conta l’impianto solare.",solar_above_why_children:"Sicuro: rispetto ai dispositivi sotto, negli ultimi 3 giorni gli manca l’impianto solare ogni volta che c’è il sole.",solar_above_why_counts:"Probabilmente giusto così: negli ultimi 3 giorni mostra ciò che consumano i dispositivi sotto, con e senza sole. Sembra quindi contare già l’impianto solare. È uguale quando qualcosa che non è nel tuo albero, come una stazione di ricarica, consuma l’eccedenza solare; in quel caso spuntalo.",solar_above_why_device:"Sicuro in base al dispositivo: conta solo ciò che lo attraversa, e l’energia solare consumata sotto non lo fa.",solar_above_why_gross:"Sicuro: è un contatore lordo creato per un altro impianto solare e non contiene questo.",solar_above_why_mismatch:"Non sicuro: i suoi valori non corrispondono ai dispositivi sotto, né con né senza l’impianto solare. Forse una batteria o un altro impianto solare non ancora collocato immette energia, un dispositivo è nel posto sbagliato o il suo sensore di potenza è invertito. In quest’ultimo caso configura {name} da solo (⋮ → «Il solare immette qui…»): lì c’è un’opzione apposita.",solar_above_why_dark:"Non ancora sicuro: negli ultimi 3 giorni c’è stato troppo poco sole per vedere se conta già l’impianto solare. Guarda di nuovo dopo due giorni di sole, o decidi con i punti qui sotto.",solar_above_why_unknown:"Non sicuro: gli ultimi 3 giorni non mostrano se conta già l’impianto solare, per esempio perché mancano valori di potenza. Guarda i punti qui sotto, poi decidi.",solar_above_sign:"Non preselezionato perché resta un punto aperto: finora questo contatore non ha mai immesso. Quando il solare produce più di quanto si consuma, la sua potenza deve scendere sotto 0. La maggior parte dei contatori lo fa: in tal caso spuntalo. Alcuni mostrano solo quanto passa, non in quale direzione; il nuovo valore sarebbe allora molto troppo alto.",solar_above_creates:"Per ogni contatore spuntato vengono creati anche gli aiutanti «… lordo» e «… potenza lorda».",solar_above_also:"A {name} manca anche {solars}. Configuralo dopo sul suo circuito; {name} comparirà di nuovo in questo elenco.",solar_above_method:"Come viene calcolato",solar_above_blocked:"{name} viene escluso qui, il resto può essere configurato. Una volta risolto, configuralo su {name} stesso (⋮ → «Il solare immette qui…»).",solar_above_off:"Resta com’è. Se non conta {solar}, il consumo non monitorato sotto {name} resta troppo basso con il sole, o scende sotto 0. Puoi farlo più tardi su {name} stesso (⋮ → «Il solare immette qui…»).",solar_above_history:"Un contatore lordo calcolato dalla potenza parte da 0 e non ha storico. Il vecchio contatore mantiene il suo storico in Home Assistant.",solar_above_check:"A cosa fare attenzione",solar_above_check_value:"Il nuovo valore dovrebbe corrispondere a quanto consumano i dispositivi sotto, o un po’ di più. Se è nettamente più basso, o circa il doppio, non spuntare il contatore.",solar_above_check_sun:"Confronta mentre {solar} produce: senza sole i due valori sono uguali e non si vede nulla.",solar_above_check_counts:"Non sai se un contatore conta già l’impianto solare? Apri lo storico della sua potenza di una giornata di sole. Se scende quando arriva il sole, o va sotto 0, non lo conta: spuntalo. Se resta a quanto consumano i dispositivi, non spuntarlo.",solar_above_check_saved:"Dopo il salvataggio, guarda il consumo non monitorato verso mezzogiorno: un valore piccolo è normale, nettamente sotto 0 no.",solar_above_check_keep:"Mantieni in Home Assistant i contatori originali e i loro sensori: i contatori lordi li leggono.",solar_setup_done_above:"Contatori lordi creati; prendono i posti di {names} nella bozza. Controlla e salva.",hint_solar_above:"{solar} immette su {device}, sotto questo contatore, ma questo contatore non lo conta. Con il sole mostra troppo poco, e il consumo non monitorato sotto è troppo basso o scende sotto 0. Sostituiscilo anch’esso con un contatore lordo; l’impianto solare resta su {device}.",hint_solar_above_unclear:"{solar} immette su {device}, sotto questo contatore, e non è chiaro se questo contatore lo conta. Guarda la sua potenza in una giornata di sole: se scende quando arriva il sole, o va sotto 0, sostituiscilo anch’esso con un contatore lordo. Se mostra ciò che i dispositivi consumano davvero, va tutto bene: nascondi questa indicazione.",hint_solar_above_mismatch:"{solar} immette su {device}, sotto questo contatore, ma i suoi valori non corrispondono ai dispositivi sotto, né con né senza l’impianto solare. Forse il suo sensore di potenza è invertito, una batteria o un altro impianto solare non ancora collocato immette energia, o un dispositivo è nel posto sbagliato. Controlla prima questo. Poi sostituiscilo anch’esso con un contatore lordo, o nascondi questa indicazione se il contatore è giusto.",hint_solar_above_also:"Lo stesso vale per: {solars}.",hint_solar_above_setup:"Configura un contatore lordo…",solar_gross_more_name:"{name} + {solar}",solar_gross_more_power_name:"{name}, potenza",solar_above_blocked_returned:"{name} ha bisogno di un sensore dell’energia immessa, e non ce n’è nessuno, o ce n’è più di uno, sicuramente adatto: va scelto nella configurazione di {name} (⋮ → «Il solare immette qui…»).",solar_above_blocked_power:"{entity}, il sensore di potenza di {name} nella tua bozza, non può essere usato per il calcolo. Scegline un altro per {name}.",hint_solar_here:"{solar} è posizionato qui come se questo contatore lo contasse, ma la sua potenza mostra che non è così: con il sole è più bassa di quanto produce l’impianto. Configura un contatore lordo, o trascina il blocco solare dove immette davvero.",hint_solar_elsewhere:"{solar} è posizionato su {device}, ma questo contatore lo conta ancora, quindi due volte. Sostituisci questo contatore con quello vero.",solar_block_pick:"Scegli il circuito…",solar_block_move:"Sposta in un altro circuito…",solar_pick_title:"Dove immette {solar}?",solar_pick_hint:"Scegli il circuito in cui l’impianto solare immette.",solar_pick_none:"Nessun circuito va ancora bene per {solar}. Aggiungi prima come dispositivo il circuito in cui immette.",solar_howto_title:"Un impianto solare immette in un circuito?",solar_howto_text:"Per mostrare dove immette, aggiungilo prima come fonte: «Produzione solare» in alto, come lo conosce Home Assistant. Poi qui appare il suo blocco, da trascinare sul suo circuito.",solar_howto_button:"Aggiungi produzione solare",solar_place_home:"All’allacciamento della casa (in nessun circuito)",solar_block_at_home:"{solar} immette all’allacciamento della casa.",solar_source_at_home:"Immette all’allacciamento della casa.",solar_source_in:"Immette in {device}.",battery_direction_hint:"Questa batteria è misurata per direzione. Modificala nelle impostazioni energia di Home Assistant.",rest_create:"Monitora come dispositivo",rest_create_here:"Crea come dispositivo",rest_menu_title:"Consumo non monitorato di {parent}",rest_suffix:"non monitorato",rest_power_suffix:"potenza",rest_title:"Consumo non monitorato come dispositivo",rest_text:"«{name}» diventa un dispositivo sotto {parent} e conta ciò che i dispositivi sottostanti non contano: {parent} meno {children}.",rest_text_home:"«{name}» diventa un dispositivo di primo livello e conta ciò che nessun dispositivo copre: il consumo della casa meno {children}.",rest_power_yes:"Anche la sua potenza viene calcolata, come «{helper}».",rest_power_no:"Senza potenza: servono un sensore di potenza per {parent} e per ogni dispositivo sottostante.",rest_power_no_home:"Senza potenza: servono un contatore di casa con sensore di potenza e un sensore di potenza per ogni dispositivo di primo livello.",rest_follows:"Gli aiutanti vengono creati subito e seguono da soli le impostazioni energetiche. Il dispositivo viene aggiunto alla tua bozza; Salva lo aggiunge alla dashboard energia.",rest_check_unknown:"Non verificato: non è stato possibile verificare se un dispositivo sottostante riparte da 0 ogni giorno (il registratore non ha risposto). Verrà verificato di nuovo alla creazione.",rest_missing_now:"Al momento senza valore: {names}. Il suo consumo conta come non monitorato finché non torna; il resto non cambia.",rest_reason_no_parent:"Questo dispositivo non è più nella bozza.",rest_reason_no_children:"Sotto non è incluso nulla, quindi non c’è consumo non monitorato.",rest_reason_no_home:"Senza contatore di casa né prelievo dalla rete, il consumo della casa non è noto.",rest_reason_external:"È coinvolta una statistica esterna, che un aiutante non può leggere.",rest_reason_daily:"Un contatore che conterebbe si azzera ogni giorno: {meters}. Quindi il consumo non monitorato non può essere contato in modo affidabile. Usa lì un contatore che continua a contare, ad esempio il totale. Se non c’è, crea per questo un aiutante «Misuratore di utilità» con «Nessun ciclo».",rest_reason_exists:"Ha già un dispositivo per il suo consumo non monitorato.",rest_created:"«{name}» creato e aggiunto alla bozza.",rest_add_power:"Aggiungi potenza",rest_power_added:"Sensore di potenza «{name}» creato e aggiunto alla bozza.",rest_mark:"Consumo non monitorato di {parent}, mantenuto aggiornato da Energy Flow Mapper",rest_auto_removed:"«{name}» non serve più: viene rimosso e i suoi aiutanti vengono eliminati.",rest_auto_power_removed:"«{name}» non può più calcolare la sua potenza, perché {parent} o un dispositivo sottostante non ha un sensore di potenza: il suo sensore di potenza viene rimosso e l’aiutante di potenza eliminato.",rest_auto_power_removed_home:"«{name}» non può più calcolare la sua potenza, perché servono un contatore di casa con sensore di potenza e un sensore di potenza per ogni dispositivo di primo livello: il suo sensore di potenza viene rimosso e l’aiutante di potenza eliminato.",rest_problem_power:"«{name}» non può più calcolare la sua potenza, perché {parent} o un dispositivo sottostante non ha un sensore di potenza. Il prossimo salvataggio nel pannello rimuove il suo sensore di potenza ed elimina l’aiutante di potenza.",rest_problem_power_home:"«{name}» non può più calcolare la sua potenza, perché servono un contatore di casa con sensore di potenza e un sensore di potenza per ogni dispositivo di primo livello. Il prossimo salvataggio nel pannello rimuove il suo sensore di potenza ed elimina l’aiutante di potenza.",rest_problem_not_counting:"{parent} ha già un altro dispositivo per il suo consumo non monitorato, quindi «{name}» non conta nulla. Rimuovine uno.",rest_problem_pending:"«{name}» aspetta il valore di un contatore indispensabile prima di contare di nuovo.",rest_problem_no_parent:"Il dispositivo a cui appartiene «{name}» non è più nelle impostazioni energetiche, quindi non conta nulla. Rimuovilo.",rest_problem_no_children:"Sotto {parent} non è più incluso nulla, quindi «{name}» non conta nulla. Rimuovilo.",rest_problem_no_home:"Senza contatore di casa né prelievo dalla rete, il consumo della casa non è noto, quindi «{name}» non conta nulla.",rest_problem_external:"«{name}» non conta nulla: è coinvolta una statistica esterna, che un aiutante non può leggere. Rimuovilo, oppure usa un sensore al posto della statistica esterna.",rest_problem_daily:"«{name}» non conta nulla: un contatore che usa ({parent}, un dispositivo sottostante o una fonte) si azzera ogni giorno. Rimuovilo, oppure usa un contatore che continua a contare.",rest_problem_daily_meters:"«{name}» non conta nulla, perché un contatore che usa si azzera ogni giorno: {meters}. Usa lì un contatore che continua a contare, oppure rimuovi «{name}».",rest_problem_unknown:"«{name}» al momento non può contare.",rest_problem_id_taken:"«{name}» non può essere ricreato: un’altra entità ora ha il suo ID entità. Rinomina quell’entità, oppure rimuovi questo dispositivo.",rest_removed_outside:"«{name}» non è più nelle impostazioni energetiche. Eliminare i suoi aiutanti?",rest_power_unused:"«{power}» non è più il sensore di potenza di «{name}», quindi non conta nulla. Reimpostalo come sensore di potenza, oppure eliminare l’aiutante?",rest_delete_helpers:"Elimina aiutanti",rest_delete_power_helper:"Elimina aiutante di potenza",rest_helpers_deleted:"Gli aiutanti di «{name}» sono stati eliminati.",rest_power_helper_deleted:"L’aiutante di potenza di «{name}» è stato eliminato.",rest_sync_failed:"Non è stato possibile aggiornare «{name}»: i suoi aiutanti potrebbero non corrispondere alle impostazioni energetiche finché un nuovo tentativo non riesce.",rest_sync_failed_many:"Non è stato possibile aggiornare {count} dispositivi resto: i loro aiutanti potrebbero non corrispondere alle impostazioni energetiche finché un nuovo tentativo non riesce.",rest_retry:"Riprova",rest_sync_done:"Dispositivi resto aggiornati.",error_rest_no_parent:"Questo dispositivo non è nelle impostazioni energetiche salvate, quindi non ha un consumo non monitorato.",error_rest_no_children:"Niente è incluso sotto questo dispositivo, quindi non c’è un consumo non monitorato.",error_rest_no_home:"Le impostazioni energetiche non hanno né un contatore di casa né una fonte rete o solare per calcolare il consumo della casa.",error_rest_external:"Un ingresso è una statistica esterna che un aiutante non può leggere. Il consumo non monitorato non può essere calcolato.",error_rest_daily:"Un contatore coinvolto si azzera ogni giorno: {meters}. Quindi il consumo non monitorato non può essere calcolato in modo affidabile. Usa lì un contatore che continua a contare, ad esempio il totale. Se non c’è, crea per questo un aiutante «Misuratore di utilità» con «Nessun ciclo».",error_rest_exists:"Questo dispositivo ha già un dispositivo resto.",error_rest_inputs_unavailable:"Nessun valore di {meters}, né ora né in precedenza: manca una lettura da cui calcolare. Controlla in Home Assistant se è disponibile, poi riprova.",error_rest_unknown:"Questo non è un dispositivo resto creato da Energy Flow Mapper presente nelle impostazioni energetiche salvate.",error_rest_power_exists:"Questo dispositivo resto ha già un sensore di potenza.",error_rest_no_power:"Il dispositivo o uno di quelli sottostanti non ha un sensore di potenza, quindi la potenza non può essere calcolata.",error_rest_name_empty:"Il nome non deve essere vuoto.",error_rest_not_removed:"Questo dispositivo resto è ancora nelle impostazioni energetiche, oppure non è stato creato da Energy Flow Mapper. Qui si possono eliminare solo gli aiutanti di un dispositivo resto rimosso dalle impostazioni energetiche.",error_rest_power_in_use:"Questo aiutante di potenza è ancora il sensore di potenza del suo dispositivo resto, oppure non è stato creato da Energy Flow Mapper. Qui si può eliminare solo un aiutante di potenza che il suo dispositivo non usa più."}};function As(e){return e?.locale.language||("undefined"==typeof document?"":document.documentElement.lang)||"en"}function Cs(e,t,s={}){var r;return((r=As(e),Es[r]??Es[r.split("-")[0]]??zs)[t]??zs[t]??t).replace(/\{(\w+)\}/g,(e,t)=>t in s?s[t]:e)}function Ms(e){return e in zs}const qs={comma_decimal:["en-US","en"],decimal_comma:["de","es","it"],quote_decimal:["de-CH"],space_comma:["fr","sv","cs"],system:void 0};function Ls(e,t,s=0){const r=e?.locale.number_format??"language",n=r in qs?qs[r]:"none"===r?["en-US"]:[As(e)];try{return new Intl.NumberFormat(n,{useGrouping:"none"!==r,maximumFractionDigits:s}).format(t)}catch{return String(t)}}function Ds(e,t){const s=Math.abs(t);return s>=1e6?`${Ls(e,t/1e6,2)} MW`:s>=1e3?`${Ls(e,t/1e3,2)} kW`:`${Ls(e,t)} W`}function Ts(e,t){const s=Math.abs(t);return s<1?`${Ls(e,1e3*t)} Wh`:`${Ls(e,t,s<10?2:s<100?1:0)} kWh`}function Hs(e,t,s){return"L"===s&&Math.abs(t)>=1e3?`${Ls(e,t/1e3,Gs(t/1e3))} m³`:`${Ls(e,t,Gs(t))} ${s}`}function Ns(e,t,s){const r="gal"===s?t/3.785411784:t;return`${Ls(e,r,Gs(r))} ${s}/min`}const Ps=["mWh","Wh","kWh","MWh","GWh","TWh","J","kJ","MJ","GJ","cal","kcal","Mcal","Gcal","thm"];function js(e){return"string"==typeof e&&Ps.includes(e)}function Is(e,t,s,r){return s?Ts(e,t):Hs(e,t,r)}function Rs(e,t,s){const r="ft³"===s,n=60*t/(r?28.316846592:1e3);return`${Ls(e,n,0!==n&&Math.abs(n)<.1?3:Gs(n))} ${r?"ft³":"m³"}/h`}function Gs(e){const t=Math.abs(e);return t<10?2:t<100?1:0}function Fs(e,t){try{return new Intl.DateTimeFormat(As(e),{dateStyle:"medium",timeStyle:"short"}).format(new Date(t))}catch{return t}}function Bs(e,t){const s=t??{},r=`error_${s.translation_key??""}`;if(s.translation_key&&Ms(r)){const t=Object.fromEntries(Object.entries(s.translation_placeholders??{}).map(([e,t])=>[e,String(t)]));return Cs(e,r,t)}return Cs(e,"error_unknown",{message:s.message??String(t)})}function Os(e,t,s){const r=e?.localize?.(`component.energy.issues.${t.type}.title`,t.placeholders??void 0)||t.type,n=t.entities.filter(([e])=>e!==s).map(([e,t])=>null==t?e:`${e} (${String(t)})`);return n.length?`${r}: ${n.join(", ")}`:r}function Zs(e,t,s,r){const{hass:n,kind:i,now:o}=e;if("water"===i)return o?Ns(n,t,e.waterUnit):Hs(n,t,e.waterUnit);if("gas"===i){if(o)return Rs(n,t,e.gasUnit);const i=void 0===s?void 0:e.unitOf(s),a=r??(e.gasSources.length?e.gasSources:e.gasDevices),l=i||void 0!==s&&e.isMeter(s)?null:function(e){const t=e.filter(e=>!!e),s=t.filter(js).length;return 0===s?"volume":s===t.length?"energy":"mixed"}(a.map(e.unitOf));return"mixed"===l?"–":Is(n,t,i?js(i):"energy"===l,e.gasUnit)}return o?Ds(n,t):Ts(n,t)}function Us(e,t){return"untracked"===e.kind||("device"===e.kind||"group"===e.kind)&&null===e.power||"source"===e.kind&&"home"===t.role}function Ws(e,t,s,r,n){const i=t.get(e.from),o=t.get(e.to);if(!i||!o)return U;const a=ks(e.power,s),l=xs(a);return O`<g class="edge edge-${e.kind}" data-from=${e.from} data-to=${e.to}>
    <path
      d=${$s(i,o,l.length-1,r)}
      fill="none"
      stroke=${n}
      stroke-width=${a}
      stroke-dasharray=${Us(e,i)?(u=a,`${Math.max(4,2*u)} ${Math.max(4,1.25*u)}`):"none"}
      stroke-linecap="butt"
    ></path>
    <polygon points=${Ss(i,o,l.half,l.length,r)} fill=${n}></polygon>
  </g>`;var u}function Vs(e,t,s){if(e?.stale)return B`<span class="sub">${s.t("home_stale",{name:s.name(e.stale)})}</span>`;if(null==e?.value&&s.hasMeter)return U;const[r,n]=null!=e?.value?["calculated"===e.basis?"home_calculated":"home_measured",e.value]:["home_measured",t];if(null===n)return U;const i=null!=e?.value&&s.tops?tt(e.value,s.tops()):null;return B`<span class="sub">${s.t(r,{power:s.format(n)})}</span>${null===i?U:B`<span class="sub coverage">${function(e,t){return t>1?Cs(e,"coverage_over"):t>0&&t<.01?Cs(e,"coverage_below_one"):Cs(e,"coverage_percent",{percent:Ls(e,Math.round(100*t))})}(s.hass,i)}</span>`}`}const Ks={periodic:null,certain:!1,reason:null,drops:[],went_negative:!1,series:[]};function Qs(e){return e?.locale.language||("undefined"==typeof document?"":document.documentElement.lang)||"en"}function Js(e,t){const s=new Date(t),r=e?.config?.time_zone,n=t=>{try{return new Intl.DateTimeFormat(Qs(e),{...t,...r?{timeZone:r}:{}}).format(s)}catch{return new Intl.DateTimeFormat(Qs(e),t).format(s)}};return{date:n({day:"numeric",month:"numeric"}),time:n({hour:"2-digit",minute:"2-digit"})}}function Ys(e,t){const s=/^(\d{4})-(\d{2})-(\d{2})$/.exec(t);if(!s)return t;const r=new Date(Date.UTC(Number(s[1]),Number(s[2])-1,Number(s[3]),12));return new Intl.DateTimeFormat(Qs(e),{day:"numeric",month:"numeric",timeZone:"UTC"}).format(r)}function Xs(e,t,s){if("utility_meter"===t.reason)return Cs(e,"evidence_utility_meter");if("last_reset"===t.reason)return Cs(e,"evidence_last_reset");const r=t.drops.at(-1);if(void 0===r)return Cs(e,"evidence_statistics");const n=t=>s?`${Ls(e,t,2)} ${s}`:Ls(e,t,2);return Cs(e,"evidence_drop",{...Js(e,r.at),before:n(r.before),after:n(r.after)})}const er=["total","total_increasing"];function tr(e,t){const s=t=>!0===e.rests?.has(t),r=null!==t.group?At(e.groups,t.group).filter(e=>!s(e)):[];return{fixed:r,all:[...r,...t.added.filter(e=>!r.includes(e)&&!s(e))]}}function sr(e,t){return null!==t.group?e.groups.find(e=>e.id===t.group)?.parent??null:e.devices.find(e=>e.stat_consumption===t.origin)?.included_in_stat??null}function rr(e,t){const{t:s}=e,r=e.info(t),n=r?r.entity_id:t.includes(":")?null:t;if(null===n)return s("sum_reason_external");if(!n.startsWith("sensor."))return s("sum_reason_not_sensor");const i=e.hass?.states[n];if(void 0===i)return s("sum_reason_unavailable");const o="electricity"===e.kind?"energy":e.kind;return(i.attributes.device_class??r?.device_class)!==o?s("sum_reason_device_class",{device_class:o}):er.includes(String(i.attributes.state_class))?null:s("sum_reason_state_class")}function nr(e,t){const s=Fe(e.sources,e.tab),r=[],n=[];let i=!1;for(const o of t){if(s.some(e=>e.stat===o)){i=!0;continue}const t=e.devices.find(e=>e.stat_consumption===o)?.stat_rate;"string"==typeof t&&""!==t?r.includes(t)||r.push(t):n.push(o)}return{rates:i||n.length?[]:r,missing:n,blockedBySource:i}}function ir(e,t){const s=new Set(Fe(e.sources,e.tab).map(e=>e.stat)),r=t.filter(t=>e.devices.some(e=>e.stat_consumption===t));return 1===r.length&&t.some(e=>s.has(e))?r[0]:null}function or(e,t){return e.some(e=>"solar"===e.type&&e.stat_energy_from===t)}function ar(e,t){const s=e=>e.filter(e=>"solar"===e.type).flatMap(e=>[e.stat_energy_from,e.stat_rate]).filter(e=>"string"==typeof e&&""!==e),r=s(e.savedSources),n=e.savedSources.filter(e=>"solar"===e.type&&"string"==typeof e.stat_energy_from).map(e=>e.stat_energy_from),i=s(e.sources).filter(e=>!r.includes(e));return t.filter(t=>!or(e.sources,t)&&(n.includes(t)||(e.inputs[t]??[]).some(e=>i.includes(e))))}function lr(e,t,s){return t.filter(t=>"holder"===e.solarHolds[t]&&!s.includes(t))}function ur(e,t,s=[]){const r=ar(e,t),n=t.filter(t=>or(e.sources,t)||"solar"===e.solarHolds[t]&&!r.includes(t)),i=lr(e,t,r),o=i.filter(e=>!s.includes(e));if(0===n.length&&0===o.length)return null;const a=t.filter(t=>!n.includes(t)&&!i.includes(t)&&!r.includes(t)&&e.devices.some(e=>e.stat_consumption===t)),l=e.sources.filter(e=>"solar"===e.type&&"string"==typeof e.stat_energy_from).map(e=>e.stat_energy_from),u=n.find(e=>l.includes(e))??(1===l.length?l[0]:void 0);return{solars:n,holders:o,devices:a,...u?{solar:u}:{}}}function cr(e,t,s){const r=[];for(const n of s){const s=t.evidence[n],i=void 0!==s&&null!==s.periodic;!0===s?.periodic?r.push({stat:n,evidence:Xs(e.hass,s,e.info(n)?.unit??null)}):i||void 0===s&&!t.failed.includes(n)||!e.info(n)?.daily_reset||r.push({stat:n,evidence:e.t("evidence_statistics")})}return r}function dr(e,t){const{devices:s}=e,{all:r}=tr(e,t),n=sr(e,t),i=r.filter(e=>s.some(t=>t.stat_consumption===e)),o=s.map(e=>e.stat_consumption).filter(t=>!0!==e.rests?.has(t)&&(e=>{const t=xe(s,e);return!r.includes(e)&&(null===n||!t.has(n))&&i.every(r=>!t.has(r)&&!xe(s,r).has(e))})(t));for(const t of Fe(e.sources,e.tab))"home"===t.role||r.includes(t.stat)||o.includes(t.stat)||o.push(t.stat);return o}const _r="https://github.com/Skylolerr/ha-energy-flow-mapper",hr={gross_off:"hour",gross_unknown:"hour",solar_term_short:"day",solar_term_high:"day"},pr="if-a-gross-meter-falls-or-jumps",mr="if-an-input-was-reset-or-replaced",gr="gaps-in-a-gross-meter",fr="solar-term-differs",vr="the-meters-above-the-circuit";function br(e){const t=e.data?.role;return"string"==typeof t?t:null}function wr(e,t=e.data?.verdict){if("solar_above"!==e.code)return br(e);const{solar:s,also:r}=e.data??{};return[t,...[s,...Array.isArray(r)?r:[]].map(String).sort()].join(" ")}function yr(e){const t=hr[e.code],s=void 0===t?void 0:e.data?.[t];return void 0!==t&&"string"==typeof s?{[t]:s}:{}}const kr=new Set(["solar_elsewhere","rest_problem","rest_power_lost","rest_removed_outside","rest_power_unused","rest_sync_failed"]),$r={not_counting:"rest_problem_not_counting",pending:"rest_problem_pending",no_parent:"rest_problem_no_parent",no_children:"rest_problem_no_children",no_home:"rest_problem_no_home",external:"rest_problem_external",daily:"rest_problem_daily",id_taken:"rest_problem_id_taken"};function xr(e){return!kr.has(e.code)&&(void 0===hr[e.code]||Object.keys(yr(e)).length>0)}function Sr(e){const t=e.data??{};return"gross_off"===e.code&&"sign"===t.cause&&"power"!==t.method&&Number(t.change_kwh)>=0}function zr(e,t){const{hass:s,t:r}=t,n=e.data??{},i="string"==typeof n.entity_id?t.sensorName(n.entity_id):"";switch(e.code){case"returned_energy":return r(!0===n.disabled?"hint_returned_energy_disabled":"hint_returned_energy",{entity:i});case"daily_in_sum":{const e=Array.isArray(n.daily)?n.daily.filter(e=>"string"==typeof e):[];return r("hint_daily_in_sum",{names:e.map(e=>t.sensorName(e)).join(", ")})}case"power_available":return r("electricity"===e.kind?"hint_power_available":"hint_flow_available",{entity:i});case"gross_off":return function(e,t){const{hass:s,t:r}=t,n=e.data??{},i=Number(n.change_kwh),o="number"==typeof n.power_kwh?n.power_kwh:null,a={meter:t.name(e.stat),change:Ts(s,i),drop:Ts(s,-i),power:null===o?"":Ts(s,o),...Er(n.hour,s)},l=i<0?null===o?"hint_gross_off_down":"hint_gross_off_down_power":null===o?"hint_gross_off_counted":"jump"===n.direction?"hint_gross_off_more":"hint_gross_off_less";return`${r(l,a)} ${r(function(e,t){const s=e.data??{};if("input"===s.cause)return"net"!==s.method||t.isSolarMeter(String(s.input))?"hint_gross_off_input":"hint_gross_off_input_net";if("solar_term"===s.cause)return"hint_gross_off_solar_term";if("power"!==s.method&&Number(s.change_kwh)<0)return"hint_gross_off_below_zero";if("sign"===s.cause)return"power"===s.method?"hint_gross_off_sign_power":"hint_gross_off_sign";return"hint_gross_off_unclear"}(e,t),{input:"string"==typeof n.input?t.sensorName(n.input):""})}`}(e,t);case"gross_unknown":{const i="string"==typeof n.input?n.input:null;return[r("power"===n.method?"hint_gross_unknown_power":"hint_gross_unknown",{meter:t.name(e.stat),length:Ar(Number(n.minutes),t),...Er(n.hour,s)}),null===i?r("hint_gross_unknown_inputs"):r("hint_gross_unknown_input",{input:t.sensorName(i)})].join(" ")}case"rest_problem":{const s=String(n.parent??""),i="daily"===n.problem?t.dailyMeters(s):"";return i?r("rest_problem_daily_meters",{name:t.name(e.stat),meters:i}):r($r[String(n.problem)]??"rest_problem_unknown",{name:t.name(e.stat),parent:"home"===s?r("home"):t.name(s)})}case"rest_power_lost":return"home"===n.parent?r("rest_problem_power_home",{name:t.name(e.stat)}):r("rest_problem_power",{name:t.name(e.stat),parent:t.name(String(n.parent??""))});case"rest_removed_outside":return r("rest_removed_outside",{name:t.name(String(n.rest))});case"rest_power_unused":return r("rest_power_unused",{name:t.name(e.stat),power:t.sensorName(String(n.power))});case"rest_sync_failed":return r("rest_sync_failed",{name:t.name(String(n.rest))});case"solar_elsewhere":return r("hint_solar_elsewhere",{solar:t.solarName(String(n.solar)),device:t.name(String(n.placed_at))});case"solar_above":{const s=Array.isArray(n.also)?n.also.filter(e=>"string"==typeof e):[],i={solar:t.solarName(String(n.solar)),device:t.name(String(n.placed_at))};return[n.placed_at===e.stat?r("hint_solar_here",i):r("needs"===n.verdict?"hint_solar_above":"mismatch"===n.why?"hint_solar_above_mismatch":"hint_solar_above_unclear",i),...s.length?[r("hint_solar_above_also",{solars:s.map(e=>t.solarName(e)).join(", ")})]:[]].join(" ")}case"solar_term_short":case"solar_term_high":return r("solar_term_short"===e.code?"hint_solar_term_short":"hint_solar_term_high",{date:Ys(s,String(n.day??"")),term:i,term_energy:Ts(s,Number(n.term_kwh)),source_energy:Ts(s,Number(n.source_kwh))});default:return e.code}}function Er(e,t){return"string"==typeof e?Js(t,e):{date:"",time:""}}function Ar(e,{hass:t,t:s}){return e<120?s("hint_minutes",{count:Ls(t,e)}):s("hint_hours",{count:Ls(t,e/60,1)})}const Cr="efm-solar-setup",Mr=new Set(["used","not_power","ours"]),qr="solar-setup-why";class Lr extends le{static properties={hass:{attribute:!1},localize:{attribute:!1},context:{attribute:!1},_solar:{state:!0},_choices:{state:!0},_preview:{state:!0},_loading:{state:!0},_error:{state:!0},_refused:{state:!0},_notice:{state:!0},_names:{state:!0},_above:{state:!0},_busy:{state:!0}};_request=0;_started=!1;_asked=!1;constructor(){super(),this.localize=e=>e,this._solar=null,this._choices={method:null,drawn:null,returned:null,invert:null,periodic:{}},this._preview=null,this._loading=!1,this._error=null,this._refused=null,this._notice=null,this._names={},this._above={},this._busy=!1}createRenderRoot(){return this}connectedCallback(){super.connectedCallback(),this.style.display="contents",this.context&&this.isUpdatePending?this.performUpdate():this._loading&&this._loadPreview()}disconnectedCallback(){super.disconnectedCallback(),this._request++}willUpdate(){if(!this._started){this._started=!0;const{solar:e,solars:t,resume:s}=this.context;s&&(this._choices={...s.choices,periodic:{...s.choices.periodic}},this._names={...s.names},this._above={...s.above});const r=s?.solar??e;this._solar=r&&t.includes(r)?r:1===t.length?t[0]:null}!this._asked&&this.hass&&this._solar&&(this._asked=!0,this._loadPreview())}_emit(e,t){this.dispatchEvent(new CustomEvent(e,{detail:t}))}_state(){return{solar:this._solar,choices:{...this._choices,periodic:{...this._choices.periodic}},names:{...this._names},above:{...this._above}}}_setSolarPower(){this._emit("set-solar-power",{solar:this._solar,state:this._state()})}_setCircuitPower(){this._emit("set-circuit-power",{stat:this.context.stat,state:this._state()})}_openSettings(e){this._emit("open-settings",{entity_id:e,state:this._state()})}_display(e){return e===this.context.stat?this.context.deviceName:this.context.solars.includes(e)?this.context.name(e):this.context.sensorName(e)}_errorText(e){const t=e??{},s=t.translation_placeholders?.entity_id;return Bs(this.hass,"string"!=typeof s?e:{...t,translation_placeholders:{...t.translation_placeholders,entity_id:this._display(s)}})}_message(e){const{method:t,drawn:s,returned:r,invert:n,periodic:i}=this._choices,o=this.context.draft();return{type:`energy_flow_mapper/${e}`,stat:this.context.stat,solar:this._solar,...t?{method:t}:{},...s?{drawn:s}:{},...r?{returned:r}:{},...null!==n?{invert:n}:{},...Object.keys(i).length?{periodic:{...i}}:{},...this.context.placeHere?{place:!0}:{},...o?{base_hash:o.base_hash,changes:o.changes}:{}}}_aboveMethods(){const e=Object.entries(this._above).flatMap(([e,{method:t}])=>t?[[e,t]]:[]);return e.length?{above:Object.fromEntries(e)}:{}}_isOn(e){return null===e.blocked&&!!e.plan?.method&&(this._above[e.stat]?.on??e.preselect)}_chooseAbove(e,t){this._above={...this._above,[e]:{...this._above[e],...t}},t.method&&(this._notice=null,this._loadPreview())}_refusedPower(e){const t=e.translation_placeholders??{},{entity_id:s,power:r,why:n}=t;return"not_offered"!==e.translation_key||"string"!=typeof s||"circuit"!==r&&"solar"!==r||"string"!=typeof n||!Mr.has(n)?null:{entity:s,power:r,why:n}}_dropPick(e){const t=e.translation_placeholders?.entity_id,{drawn:s,returned:r}=this._choices;return void 0!==t&&(t===s||t===r)&&(this._choices={...this._choices,drawn:t===s?null:s,returned:t===r?null:r},!0)}_dropMethod(){this._choices={...this._choices,method:null},this._notice=this.localize("solar_setup_method_gone")}async _loadPreview(){const e=this.hass,t=this._solar;if(!e||!t)return;const s=++this._request,r=()=>s!==this._request||this._solar!==t;this._loading=!0,this._error=null,this._refused=null;let n=!1,i=!1,o=!1;for(;;)try{const t=await e.callWS({...this._message("solar_setup_preview"),...this._aboveMethods()});if(r())return;const s=this._choices.method;if(s&&!o&&!t.methods.some(e=>e.method===s&&e.offered)){o=!0,this._dropMethod();continue}return this._preview=t,void(this._loading=!1)}catch(e){if(r())return;const t=e??{};if("conflict"===t.translation_key&&!n){n=!0;try{await this.context.reload()}catch{}if(r())return;continue}const s=this._refusedPower(t);if(null!==s)return this._refused=s,void(this._loading=!1);if("not_offered"===t.translation_key&&!i&&this._dropPick(t)){i=!0,this._notice=this._errorText(e);continue}return this._error=this._errorText(e),void(this._loading=!1)}}_choose(e){this._choices={...this._choices,...e},this._notice=null,this._loadPreview()}_pickSolar(e){this._solar=e,this._asked=!0,this._preview=null,this._above={},this._error=null,this._notice=null,this._loadPreview()}_nameOf(e,t){const s=this._names[e];if(void 0!==s)return s;const r=this.localize,n=this.context.deviceName,i=t.power.solar?this.context.sensorName(t.power.solar):"";switch(e){case"energy":return r("solar_gross_name",{name:n});case"power":return r("solar_gross_power_name",{name:n});case"solar_power":return r("solar_term_power_name",{name:i});default:return r("solar_term_energy_name",{name:i})}}_why(){const e=this.localize,t=this._preview;return this._solar?null!==this._refused?e("solar_setup_why_power"):null!==this._error?e("solar_setup_why_failed"):this._loading||null===t||this.context.busy?e("solar_setup_why_checking"):t.blocked?e("solar_setup_why_blocked"):t.method?t.helpers.some(({role:e})=>!this._nameOf(e,t).trim())?e("solar_setup_why_names"):null:e("solar_setup_why_method"):e("solar_setup_why_solar")}async _create(){const e=this.hass,t=this._preview;if(!e||!t||this._busy||null!==this._why())return;const s=this.context.stat,r=this.context.deviceName,n=Object.fromEntries(t.helpers.map(({role:e})=>[e,this._nameOf(e,t).trim()])),i=(t.above??[]).filter(e=>this._isOn(e));this._busy=!0,this._notice=null;try{const o=await e.callWS({...this._message("create_solar_setup"),method:t.method,drawn:t.drawn,...t.returned?{returned:t.returned}:{},invert:t.invert,offset:t.offset,names:n,...i.length?{above:i.map(({stat:e,plan:t,gross:s})=>({stat:e,method:t.method,offset:t.offset,names:this._aboveNames(e,!0===s,t)}))}:{}}),a={stat:s,entity_id:o.entity_id,stat_rate:o.stat_rate,old:r,name:n.energy??"",above:o.above??[]};this._emit("created",a)}catch(e){const t=e??{},r=t.translation_key??"";if("conflict"===r){try{await this.context.reload()}catch{}this._notice=this.localize("solar_setup_conflict")}else"not_offered"===r&&null===this._refusedPower(t)?t.translation_placeholders?.entity_id===s?this._dropMethod():(this._dropPick(t),this._notice=this._errorText(e)):"values_changed"===r?this._notice=this._errorText(e):"not_offered"!==r&&this._emit("failed",{error:e});this._loadPreview()}finally{this._busy=!1}}_aboveNames(e,t,s){const r=this.context.name(e),n=Object.fromEntries(["solar_power","solar_energy"].filter(e=>s.helpers.some(t=>t.role===e)).map(e=>[e,this._nameOf(e,s).trim()]));if(t){const e=this.localize("solar_gross_more_name",{name:r,solar:this._display(this._solar??"")});return{...n,energy:e,power:this.localize("solar_gross_more_power_name",{name:e})}}return{...n,energy:this.localize("solar_gross_name",{name:r}),power:this.localize("solar_gross_power_name",{name:r})}}_t(e,t){return Ms(e)?this.localize(e,t):e}_device(e){const t=this.hass?.entities?.[e]?.device_id,s=t?this.hass?.devices?.[t]:void 0;return s?.model||s?.name_by_user||s?.name||"Shelly"}render(){const e=this.localize,{deviceName:t,solars:s}=this.context,r=null!==this._solar?this.context.innerPlace?.(this._solar)??null:null,n=B`<h2>${e("solar_setup_title",{name:t})}</h2>
      <p class="hint">${e("solar_setup_intro")}</p>
      ${null!==r?B`<p class="hint solar-inner-place">
            ${e("solar_setup_intro_inner",{solar:this.context.name(this._solar),place:r,name:t})}
          </p>`:U}`;if(0===s.length)return B`${n}
        <p class="warning solar-no-solar">${e("solar_setup_no_solar")}</p>
        <div class="dialog-actions">
          <button @click=${()=>this._emit("close")}>${e("cancel")}</button>
        </div>`;const i=this._preview,o=this._busy?null:this._why();return B`${n}
      ${1===s.length?B`<h3>${e("solar_setup_source")}</h3>
            <p class="solar-source">${this.context.name(s[0])}</p>`:B`<fieldset class="solar-sources">
            <legend>${e("solar_setup_source")}</legend>
            ${s.map(e=>B`<label class="check">
                <input
                  type="radio"
                  name="solar-source"
                  value=${e}
                  .checked=${this._solar===e}
                  ?disabled=${this._busy}
                  @change=${()=>this._pickSolar(e)}
                />
                ${this.context.name(e)}
              </label>`)}
          </fieldset>`}
      <div class="solar-status" aria-live="polite">
        ${this._loading?B`<p class="hint solar-checking">${e("checking")}</p>`:U}
        ${null!==this._error?B`<p class="warning solar-error">${this._error}</p>`:U}
        ${null!==this._refused?this._renderRefused(this._refused):U}
        ${null!==this._notice?B`<p class="warning solar-notice">${this._notice}</p>`:U}
      </div>
      ${null!==this._error?B`<button class="solar-retry" @click=${()=>{this._loadPreview()}}>${e("solar_setup_retry")}</button>`:U}
      ${null!==this._refused?B`<button class="solar-refused-action" @click=${()=>"solar"===this._refused?.power?this._setSolarPower():this._setCircuitPower()}>
            ${"solar"===this._refused.power?e("solar_setup_set_solar_power"):e("solar_setup_set_circuit_power",{name:t})}
          </button>`:U}
      ${"not_power"===this._refused?.why?B`<button class="solar-refused-check" @click=${()=>{this._loadPreview()}}>
            ${e("solar_setup_check_again")}
          </button>`:U}
      ${null!==i?this._renderPreview(i):U}
      ${null!==this._solar&&(this.context.canPlace?.(this._solar)??!0)?B`<button
            class="link solar-place-only"
            ?disabled=${this._busy}
            @click=${()=>this._emit("place",{stat:this.context.stat,solar:this._solar})}
          >
            ${e("solar_setup_place_only")}
          </button>`:U}
      <div class="dialog-actions">
        ${null!==o?B`<span class="hint solar-why" id=${qr}>${o}</span>`:U}
        <button @click=${()=>this._emit("close")}>${e("cancel")}</button>
        <button
          class="primary solar-create"
          aria-describedby=${null!==o?qr:U}
          ?disabled=${null!==o||this._busy}
          @click=${()=>{this._create()}}
        >
          ${this._busy?e("creating"):e("solar_setup_button")}
        </button>
      </div>`}_renderRefused(e){const t="solar"===e.power?this._display(this._solar??""):this.context.deviceName;return B`<p class="warning solar-refused">
      ${this._t(`solar_setup_power_refused_${e.why}`,{entity:this.context.sensorName(e.entity),owner:t})}
    </p>`}_renderPreview(e){const t=this.localize,s=e.method,r=null!==s&&"power"!==s,n=e.blocked;return B`<fieldset class="solar-methods">
        <legend>${t("solar_setup_method")}</legend>
        ${e.methods.map(t=>this._renderMethod(e,t))}
      </fieldset>
      ${r&&(e.drawn_candidates.length>1||e.drawn_candidates.some(e=>e.disabled))?this._renderPicker(e,"drawn",e.drawn_candidates,e.drawn):U}
      ${"em"===s||"plug"===s?this._renderPicker(e,"returned",e.returned_candidates,e.returned):U}
      ${this._renderInputs(e)} ${this._renderPower(e)} ${r?this._renderSolarTerm(e):U}
      ${n?B`<p class="warning solar-blocked">
              ${this._errorText({translation_key:n,translation_placeholders:{entity_id:e.blocked_entity??this.context.stat}})}
            </p>
            ${this._renderBlockedAction(e,n)}`:B`${this._renderHelpers(e)} ${this._renderAbove(e)}`}`}_renderAbove(e){const t=this.localize,s=e.above??[];if(0===s.length)return U;const r=this._display(this._solar??""),n=s.some(e=>this._isOn(e)&&"power"===e.plan?.method);return B`<section class="solar-above" aria-labelledby="solar-above-title">
      <h3 id="solar-above-title">${t("solar_above_title")}</h3>
      <p class="hint">${t("solar_above_intro",{name:this.context.deviceName,solar:r})}</p>
      ${s.map(e=>this._renderAboveRow(e,r))}
      ${s.some(e=>this._isOn(e))?B`<p class="hint solar-above-creates">${t("solar_above_creates")}</p>`:U}
      ${n?B`<p class="hint solar-above-history">${t("solar_above_history")}</p>`:U}
      <details class="solar-above-check" ?open=${s.some(e=>"unclear"===e.verdict)}>
        <summary>${t("solar_above_check")}</summary>
        <ul>
          <li>${t("solar_above_check_value")}</li>
          <li>${t("solar_above_check_sun",{solar:r})}</li>
          <li>${t("solar_above_check_counts")}</li>
          <li>${t("solar_above_check_saved")}</li>
          <li>${t("solar_above_check_keep")}</li>
        </ul>
        <a class="readme" href=${"https://github.com/Skylolerr/ha-energy-flow-mapper#the-meters-above-the-circuit"} target="_blank" rel="noreferrer">${t("hint_readme")}</a>
      </details>
    </section>`}_renderAboveRow(e,t){const s=this.localize,{stat:r,plan:n}=e,i=this.context.name(r),o=this._isOn(e),a=e=>Ds(this.hass,e),l=n?.live,u=(n?.methods??[]).filter(e=>e.offered),c=n?.methods.find(e=>e.method===n.method);return B`<div class="solar-above-row" data-stat=${r}>
      <label class="check">
        <input
          type="checkbox"
          class="solar-above-on"
          .checked=${o}
          ?disabled=${null!==e.blocked||!n?.method||this._busy}
          @change=${e=>this._chooseAbove(r,{on:e.target.checked})}
        />
        <span class="solar-input-name">${i}</span>
      </label>
      ${l&&null!==l.circuit_w&&null!==l.gross_w?B`<p class="solar-above-live">
            ${s("solar_above_live",{now:a(l.circuit_w),then:a(l.gross_w)})}
            ${null!==e.used_w?s(e.used_all?"solar_above_used":"solar_above_used_part",{used:a(e.used_w)}):U}
          </p>`:U}
      <p class="hint solar-above-why ${e.verdict}">
        ${this._t(`solar_above_why_${"counts"===e.verdict?"counts":e.why}`,{name:i,solar:t})}
      </p>
      ${e.also.length&&"needs"===e.verdict?B`<p class="hint solar-above-also">
            ${s("solar_above_also",{name:i,solars:e.also.map(e=>this.context.name(e)).join(", ")})}
          </p>`:U}
      ${u.length>1?B`<label class="solar-picker">
            ${s("solar_above_method")}
            <select
              class="solar-above-method"
              ?disabled=${this._busy}
              @change=${e=>this._chooseAbove(r,{method:e.target.value})}
            >
              ${n?.method&&u.some(e=>e.method===n.method)?U:B`<option value="" disabled .selected=${!0}>${s("solar_setup_choose")}</option>`}
              ${u.map(e=>B`<option value=${e.method} .selected=${e.method===n?.method}>
                    ${this._t(`solar_method_${e.method}`)}
                  </option>`)}
            </select>
          </label>`:U}
      ${!c?.offered||c.verified||!c.reason||e.signed&&"unverified_power_unsigned"===c.reason?U:B`<p class="hint solar-above-status">
            ${"children"===e.why&&"needs"===e.verdict&&"unverified_power_unsigned"===c.reason?s("solar_above_sign"):this._t(`reason_${c.reason}`,{device:this._device(n.drawn)})}
          </p>`}
      ${n?.power_reason&&null===e.blocked?B`<p class="hint solar-above-power-not-kept">${s("solar_setup_power_not_kept",{device:i})}</p>`:U}
      ${null!==e.blocked?B`<p class="warning solar-above-blocked">
            ${"choose_returned"===e.blocked?s("solar_above_blocked_returned",{name:i}):null===n?s("solar_above_blocked_power",{entity:this._display(e.blocked_entity??r),name:i}):this._errorText({translation_key:e.blocked,translation_placeholders:{entity_id:e.blocked_entity??r}})}
            ${s("solar_above_blocked",{name:i})}
          </p>`:o||"counts"===e.verdict?U:B`<p class="hint solar-above-off">${s("solar_above_off",{name:i,solar:t})}</p>`}
    </div>`}_renderMethod(e,t){const s=this.localize,{method:r}=t,n=t.verified?"verified":t.offered?"unverified":"not-offered";return B`<div class="solar-method ${n}" data-method=${r}>
      <label class="check">
        <input
          type="radio"
          name="solar-method"
          value=${r}
          .checked=${e.method===r}
          ?disabled=${!t.offered||this._busy}
          @change=${()=>this._choose({method:r})}
        />
        <span>${this._t(`solar_method_${r}`)}</span>
        ${e.suggested===r?B`<span class="solar-suggested">${s("solar_method_suggested")}</span>`:U}
      </label>
      <p class="hint solar-method-hint">${this._t(`solar_method_${r}_hint`)}</p>
      ${t.reason?B`<p class="hint solar-method-status">
            ${this._t(`reason_${t.reason}`,{device:this._device(e.drawn)})}
          </p>`:U}
    </div>`}_renderPicker(e,t,s,r){const n=this.localize,i=e=>this.context.sensorName(e);return B`<label class="solar-picker">
        ${n("drawn"===t?"solar_setup_drawn":"solar_setup_returned")}
        <select
          class="solar-${t}"
          ?disabled=${this._busy}
          @change=${e=>this._choose({[t]:e.target.value||null})}
        >
          ${null===r?B`<option value="" .selected=${!0}>${n("solar_setup_choose")}</option>`:U}
          ${s.map(e=>B`<option value=${e.entity} .selected=${e.entity===r}>
                ${e.disabled?n("solar_setup_disabled_option",{entity:i(e.entity)}):i(e.entity)}
              </option>`)}
        </select>
      </label>
      ${s.filter(t=>t.disabled&&t.entity!==e.blocked_entity).map(e=>B`<p class="hint solar-disabled">
            ${n("solar_setup_disabled_sensor",{entity:i(e.entity)})}
            <button
              class="link"
              ?disabled=${this._busy}
              @click=${()=>this._openSettings(e.entity)}
            >
              ${n("solar_setup_open_settings")}
            </button>
          </p>`)}`}_renderInputs(e){const t=this.localize,s=[e.drawn,...e.returned?[e.returned]:[],...null===e.power.solar&&this._solar?[this._solar]:[]];return B`<h3>${t("solar_setup_inputs")}</h3>
      ${[...new Set(s)].map(t=>this._renderInput(e,t))}`}_renderInput(e,t){const s=this._display(t),r=(e,t)=>B`<div class="solar-input-head">
        <span class="solar-input-name">${s}</span>
        ${function(e){const{series:t,drops:s}=e;if(0===t.length)return U;const r=t.map(([e])=>Date.parse(e)),n=t.map(([,e])=>e),[i,o]=[Math.min(...r),Math.max(...r)],[a,l]=[Math.min(...n),Math.max(...n)],u=e=>e-6,c=e=>o===i?60:3+(Math.min(Math.max(e,i),o)-i)/(o-i)*u(120),d=e=>l===a?14:25-(Math.min(Math.max(e,a),l)-a)/(l-a)*u(28),_=e=>Math.round(10*e)/10,h=t.map(([e,t])=>`${_(c(Date.parse(e)))},${_(d(t))}`).join(" ");return B`<svg
    class="solar-sparkline"
    viewBox="0 0 120 28"
    width="120"
    height="28"
    aria-hidden="true"
  >
    <polyline points=${h} fill="none" stroke="currentColor" stroke-width="1.5"></polyline>
    ${s.map(e=>O`<circle class="drop" cx=${_(c(Date.parse(e.at)))} cy=${_(d(e.after))} r="2.5"></circle>`)}
  </svg>`}(t)}
      </div>
      <p class="hint solar-evidence">${e}</p>`;if("daily_check_failed"===e.blocked)return B`<div class="solar-input" data-entity=${t}>
        ${r(this.localize("evidence_unchecked"),Ks)}
      </div>`;const n=e.evidence[t]??Ks,i=this.hass?.states[t]?.attributes.unit_of_measurement,o=function(e,t,s){return t.certain||t.periodic||t.drops.length?Xs(e,t,s):Cs(e,!1===t.periodic?"evidence_lifetime":"evidence_no_data")}(this.hass,n,"string"==typeof i?i:null);return B`<div class="solar-input" data-entity=${t}>
      ${r(o,n)} ${this._renderDaily(t,s,n)}
    </div>`}_renderDaily(e,t,s){const r=this.localize,n=this._choices.periodic[e],i=t=>this._choose({periodic:{...this._choices.periodic,[e]:t}}),o=r("solar_setup_daily");if(s.certain)return B`<label class="check">
          <input type="checkbox" class="solar-daily" .checked=${!0} disabled aria-label=${`${t}: ${o}`} />
          ${o}
        </label>
        <p class="hint solar-daily-locked">
          ${r("solar_setup_daily_locked",{evidence:Xs(this.hass,s,null)})}
        </p>`;if(null===s.periodic){if(e===this._solar)return U;const s=s=>{const o=r("daily"===s?"solar_setup_daily":"solar_setup_lifetime");return B`<label class="check">
          <input
            type="radio"
            class="solar-daily-choice"
            name="solar-daily-${e}"
            value=${s}
            aria-label=${`${t}: ${o}`}
            .checked=${n===("daily"===s)}
            ?disabled=${this._busy}
            @change=${()=>i("daily"===s)}
          />
          ${o}
        </label>`};return B`<div role="radiogroup" aria-label=${r("solar_setup_daily_question",{name:t})}>
        ${s("daily")} ${s("lifetime")}
      </div>`}return B`<label class="check">
        <input
          type="checkbox"
          class="solar-daily"
          aria-label=${`${t}: ${o}`}
          .checked=${n??s.periodic}
          ?disabled=${this._busy}
          @change=${e=>i(e.target.checked)}
        />
        ${o}
      </label>
      ${void 0===n?B`<p class="hint">${r("solar_setup_daily_hint")}</p>`:U}`}_renderPower(e){const t=this.localize,{power:s,live:r}=e,n=e=>t(`solar_setup_from_${e??"saved"}`),i=e=>null===e?"–":Ds(this.hass,e),o=!["solar_needs_power","solar_needs_data","daily_without_power","no_safe_method"].includes(e.blocked??""),a=e.helpers.some(({role:e})=>"power"===e);return B`<h3>${t("solar_setup_power_title")}</h3>
      <p class="hint solar-circuit-power">
        ${s.circuit?t("solar_setup_circuit_power",{entity:this.context.sensorName(s.circuit),from:n(s.circuit_from)}):t("solar_setup_circuit_none")}
      </p>
      <p class="hint solar-solar-power">
        ${s.solar?t("solar_setup_solar_power",{entity:this.context.sensorName(s.solar),from:n(s.solar_from)}):t("solar_setup_solar_none")}
        ${null===s.solar&&o?B`<button class="link solar-set-power" ?disabled=${this._busy} @click=${()=>this._setSolarPower()}>
              ${t("solar_setup_set_solar_power")}
            </button>`:U}
      </p>
      ${e.power_reason?B`<p class="hint solar-power-reason">${this._t(`reason_${e.power_reason}`)}</p>
            <p class="hint solar-power-not-kept">
              ${t("solar_setup_power_not_kept",{device:this.context.deviceName})}
            </p>`:U}
      ${a?B`<p class="solar-live">
              ${t("solar_setup_live",{circuit:i(r.circuit_w),solar:i(r.solar_w),gross:i(r.gross_w)})}
            </p>
            <p class="hint">${t("solar_setup_live_hint")}</p>
            <label class="check">
              <input
                type="checkbox"
                class="solar-invert"
                .checked=${e.invert}
                ?disabled=${this._busy}
                @change=${e=>this._choose({invert:e.target.checked})}
              />
              ${t("solar_setup_invert")}
            </label>
            <p class="hint">${t("solar_setup_invert_hint")}</p>`:U}
      ${"power"===e.method?B`<p class="hint solar-power-history">${t("solar_setup_power_history")}</p>`:U}`}_renderSolarTerm(e){const t=this.localize,{kind:s,reuse:r}=e.solar_term;return"counter"===s?B`<p class="hint solar-counter">
        ${t("solar_setup_counter_night",{solar:this._display(this._solar??"")})}
      </p>`:"integral"!==s?U:B`${r?B`<p class="hint solar-reuse">${t("solar_setup_reuse",{entity:this.context.sensorName(r)})}</p>`:U}
      <p class="hint solar-hold">${t("solar_setup_hold")}</p>`}_renderBlockedAction(e,t){const s=this.localize,r=(e,t)=>B`<button class="solar-blocked-action" @click=${t}>${e}</button>`;switch(t){case"solar_needs_power":case"solar_needs_data":return r(s("solar_setup_set_solar_power"),()=>this._setSolarPower());case"daily_without_power":case"no_safe_method":{const t=this.context.deviceName,n=this._display(this._solar??""),i=e.power.circuit,o=null!==i&&e.methods.some(e=>"power"===e.method&&"unusable_power"===e.reason);return B`${null===i?B`<p class="hint solar-missing-power">${s("solar_setup_missing_power",{name:t})}</p>`:U}
        ${o?B`<p class="hint solar-unusable-power">
              ${s("solar_setup_unusable_power",{entity:this.context.sensorName(i),name:t})}
            </p>`:U}
        ${null===e.power.solar?B`<p class="hint solar-missing-power">${s("solar_setup_missing_power",{name:n})}</p>`:U}
        ${null===i||o?r(s("solar_setup_set_circuit_power",{name:t}),()=>this._setCircuitPower()):U}
        ${o?r(s("solar_setup_open_settings"),()=>this._openSettings(i)):U}
        ${null===e.power.solar?r(s("solar_setup_set_solar_power"),()=>this._setSolarPower()):U}`}case"daily_check_failed":case"input_not_ready":case"not_offered":return r(s("solar_setup_check_again"),()=>this._choose({}));case"unsupported_input":case"solar_already_in_meter":return null!==e.blocked_entity&&e.blocked_entity===e.power.solar?r(s("solar_setup_set_solar_power"),()=>this._setSolarPower()):null!==e.blocked_entity&&e.blocked_entity===e.power.circuit?r(s("solar_setup_set_circuit_power",{name:this.context.deviceName}),()=>this._setCircuitPower()):U;case"input_disabled":case"returned_disabled":return e.blocked_entity?r(s("solar_setup_open_settings"),()=>this._openSettings(e.blocked_entity??"")):U;default:return U}}_renderHelpers(e){const t=this.localize;if(0===e.helpers.length)return U;const s=e=>this.context.sensorName(e),{power:r,method:n,offset:i}=e,o=e.solar_term.reuse?s(e.solar_term.reuse):"counter"===e.solar_term.kind?this._display(this._solar??""):this._nameOf("solar_energy",e),a=e.returned?s(e.returned):"?",l="em"===n?`${s(e.drawn)} − ${a} + ${o}`:"plug"===n?`${s(e.drawn)} − 2 × ${a} + ${o}`:`${s(e.drawn)} + ${o}`,u=r.circuit?s(r.circuit):"?",c=e.helpers.some(({role:e})=>"power"===e);return B`<h3>${t("solar_setup_preview")}</h3>
      <ul class="solar-helpers">
        ${e.helpers.map(({role:o})=>B`<li>
            <label
              >${(o=>{switch(o){case"solar_power":return t("solar_setup_role_solar_power");case"solar_energy":return t("solar_setup_role_solar_energy");case"power":return t("solar_setup_power",{formula:`${e.invert?`−1 × ${u}`:u} + ${r.solar?s(r.solar):"?"}`});default:return"power"===n?t("solar_setup_role_energy_power"):t("solar_setup_energy",{formula:i?`${l} + ${i} kWh`:l})}})(o)}
              <input
                type="text"
                class="solar-name"
                data-role=${o}
                .value=${this._nameOf(o,e)}
                ?disabled=${this._busy}
                @input=${e=>this._names={...this._names,[o]:e.target.value}}
              />
            </label>
            ${"energy"===o&&"power"!==n&&i?B`<p class="hint solar-offset">${t("solar_setup_offset",{offset:String(i)})}</p>`:U}
          </li>`)}
      </ul>
      <p class="hint">
        ${t(c?"solar_setup_text":"solar_setup_text_no_power",{name:this.context.deviceName})}
      </p>`}}customElements.get(Cr)||customElements.define(Cr,Lr);const Dr="energy-flow-mapper-panel",Tr="energy_flow_mapper",Hr=4e3,Nr="__home__",Pr=.1,jr=2.5,Ir=.9,Rr=.8,Gr=48,Fr="energy_flow_mapper.orientation",Br="energy_flow_mapper.coverage",Or="energy_flow_mapper.helper_marks",Zr="energy_flow_mapper.free_collapsed",Ur="energy_flow_mapper.draft",Wr=["electricity","water","gas"],Vr=["single","inverted","two"],Kr={single:"power_variant_single",inverted:"power_variant_inverted",two:"power_variant_two"},Qr={grid:{single:"power_variant_single_grid",inverted:"power_variant_inverted_grid",two:"power_variant_two_grid"},battery:{single:"power_variant_single_battery",inverted:"power_variant_inverted_battery",two:"power_variant_two_battery"}},Jr=new Set(["import","export","production","discharge","charge","gas","water","home"]),Yr=new Set(["import","export","discharge","charge"]);function Xr(e,t){const s=e[t];return"string"==typeof s?s:""}const en=new Set(["unknown_group","group_parents_differ","group_loop","group_exists"]),tn="src:",sn="var(--accent-color, #ff9800)";function rn(e){switch(e){case"import":case"export":case"production":case"battery":case"water":case"gas":case"home":return e;case"discharge":case"charge":return"battery";default:return null}}function nn(e){const t=new Date(e),s=e=>String(e).padStart(2,"0");return[t.getFullYear(),s(t.getMonth()+1),s(t.getDate()),s(t.getHours()),s(t.getMinutes()),s(t.getSeconds())].join("-")}function on(e,t){an(e,new Blob([JSON.stringify(t,null,2)],{type:"application/json"}))}function an(e,t){const s=URL.createObjectURL(t),r=document.createElement("a");r.href=s,r.download=e,r.click(),setTimeout(()=>URL.revokeObjectURL(s),0)}function ln(e){try{return localStorage.getItem(e)}catch{return null}}function un(e,t){try{localStorage.setItem(e,t)}catch{}}function cn(e,t,s=[]){try{t.length?localStorage.setItem(Ur,JSON.stringify({hash:e,changes:t,steps:s})):localStorage.removeItem(Ur)}catch{}}class dn extends le{static properties={hass:{attribute:!1},narrow:{type:Boolean,reflect:!0},_snapshot:{state:!0},_loadError:{state:!0},_changes:{state:!0},_validation:{state:!0},_selected:{state:!0},_collapsed:{state:!0},_dragged:{state:!0},_dropTarget:{state:!0},_search:{state:!0},_dialog:{state:!0},_busy:{state:!0},_restFailed:{state:!0},_toast:{state:!0},_renameValue:{state:!0},_zoom:{state:!0},_period:{state:!0},_orientation:{state:!0},_coverage:{state:!0},_typeMarks:{state:!0},_freeCollapsed:{state:!0},_news:{state:!0},_ignored:{state:!0},_dismissed:{state:!0},_places:{state:!0},_energy:{state:!0},_tab:{state:!0},_find:{state:!0},_findIndex:{state:!0},_multi:{state:!0},_selectMode:{state:!0},_toolsOpen:{state:!0},_helpOpen:{state:!0},_sumCheck:{state:!0}};_haTexts=!1;_exporting=!1;_suggestionMemo=null;_draftMemo=new Map;_steps=new WeakMap;_seenGroups=new Set;_groupNames=new Map;_toPng=yt;_standsIn=new Map;_loading=!1;_draftChecked=!1;_validateRequest=0;_energyRequest=0;_sumSession=0;_setupResume=null;_toastTimer;_fitted=!1;_autoFit=!0;_resizeObserver;_observed=null;_footerObserver;_observedFooter=null;_pointers=new Map;_pointerType="mouse";constructor(){super(),this.narrow=!1,this._snapshot=null,this._loadError=null,this._changes=[],this._validation=null,this._selected=null,this._collapsed=new Set,this._dragged=null,this._dropTarget=null,this._search="",this._dialog=null,this._busy=!1,this._toast=null,this._renameValue="",this._zoom={x:0,y:0,k:1},this._period="now",this._orientation="vertical"===ln(Fr)?"vertical":"horizontal",this._coverage="off"!==ln(Br),this._typeMarks="on"===ln(Or),this._freeCollapsed="on"===ln(Zr),this._news=null,this._ignored=[],this._dismissed=[],this._restFailed=[],this._places={},this._energy=null,this._tab="electricity",this._find="",this._findIndex=0,this._multi=new Set,this._selectMode=!1,this._toolsOpen=!1,this._helpOpen=!1,this._sumCheck={evidence:{},failed:[],pending:[]}}_onKeyDown=e=>{const t=e.composedPath(),s=t[0],r=s instanceof HTMLElement?s:void 0,n=!r||r===document.body||r===document.documentElement,i=!!r&&(["INPUT","TEXTAREA","SELECT"].includes(r.tagName)||!0===r.isContentEditable);(e.ctrlKey||e.metaKey)&&!e.shiftKey&&"z"===e.key.toLowerCase()&&!this._dialog&&this._changes.length>0&&(n||t.includes(this))&&!i&&(e.preventDefault(),this._undoChange())};connectedCallback(){super.connectedCallback(),window.addEventListener("keydown",this._onKeyDown),window.addEventListener("dialog-closed",this._onHaDialogClosed)}_t(e,t={}){return Cs(this.hass,e,t)}_localize=(e,t={})=>this._t(e,t);willUpdate(e){if(!e.has("hass")||!this.hass||this._snapshot||this._loading||this._loadError||this._load(),e.has("_changes"))for(const e of this._changes)"create_group"===e.type&&this._seenGroups.add(e.id);if("sum"===this._dialog?.kind){const e=this._sumContext(),{all:t}=tr(e,this._dialog),{evidence:s,failed:r,pending:n}=this._sumCheck,i=t.filter(e=>!(e in s)&&!r.includes(e)&&!n.includes(e));i.length>0&&null===ur(e,t,this._dialog.grossOk)&&this._checkSum(i)}if("rest"===this._dialog?.kind){const{evidence:e,failed:t,pending:s}=this._sumCheck,r=ts(this._restPrefs(),this._dialog.parent,[...this._rests()]).filter(r=>!(r in e)&&!t.includes(r)&&!s.includes(r));r.length>0&&this._checkSum(r)}if((e.has("_changes")||e.has("_snapshot"))&&this._multi.size){const e=this.draft,t=this._groups,s=[...this._multi].filter(s=>s.startsWith(kt)?t.some(e=>$t(e.id)===s):e.some(e=>e.stat_consumption===s));s.length!==this._multi.size&&(this._multi=new Set(s))}}async _load(){if(this.hass){this._loading=!0;try{this._snapshot=await this.hass.callWS({type:`${Tr}/get`}),this._loadError=null,this._ignored=this._snapshot.ignored_suggestions??[],this._dismissed=this._snapshot.dismissed_hints??[],this._places=this._snapshot.solar_places??{},this._checkNews(!0===this._snapshot.used),this._collapseGroups(this._snapshot),this._restoreDraft(this._snapshot.hash),this._keepDraft(),this._loadHaTexts()}catch(e){this._loadError=Bs(this.hass,e)}finally{this._loading=!1}await Promise.all([this._validate(),this._loadEnergy()])}}_collapseGroups(e){for(const t of Object.values(e.groups??{}).flatMap(e=>e??[]))this._groupNames.set(t.id,t.name);const t=Object.values(e.groups??{}).flatMap(e=>(e??[]).map(e=>e.id)).filter(e=>!this._seenGroups.has(e));for(const e of t)this._seenGroups.add(e);t.length&&(this._collapsed=new Set([...this._collapsed,...t.map($t)]))}_restoreDraft(e){if(this._draftChecked)return;this._draftChecked=!0;const t=function(){try{const e=JSON.parse(localStorage.getItem(Ur)??"null");return e&&"string"==typeof e.hash&&Array.isArray(e.changes)?e:null}catch{return null}}();t&&!this._changes.length&&(t.hash===e?(this._restoreSteps(t),this._changes=t.changes,this._showToast(this._t("draft_restored"))):(cn(e,[]),this._showToast(this._t("draft_outdated"))))}_restoreSteps(e){const t=e.steps;if(!Array.isArray(t)||t.length!==e.changes.length)return;let s=0;for(let r=1;r<=t.length;r++)r!==t.length&&t[r]===t[s]||(this._bundle(e.changes.slice(s,r)),s=r)}_keepDraft(){if(!this._draftChecked||!this._snapshot)return;const e=[];let t;for(const[s,r]of this._changes.entries()){const n=this._steps.get(r);e.push(s>0&&void 0!==n&&n===t?e[s-1]:s),t=n}cn(this._snapshot.hash,this._changes,e)}_loadHaTexts(){!this._haTexts&&this.hass?.loadBackendTranslation&&(this._haTexts=!0,this.hass.loadBackendTranslation("issues","energy").then(()=>this.requestUpdate()).catch(()=>{this._haTexts=!1}))}setPeriod(e){this._period=e,this._energy=null,this._loadEnergy()}async _loadEnergy(){const e=++this._energyRequest;if(this.hass&&this._snapshot&&"now"!==this._period)try{const t=await this.hass.callWS({type:`${Tr}/energy`,period:this._period,...this._changes.length?{base_hash:this._snapshot.hash,changes:this._changes}:{}});e===this._energyRequest&&(this._energy=t)}catch(t){e===this._energyRequest&&await this._handleError(t)}else this._energy=null}setTab(e){e!==this._tab&&(this._tab=e,this._selected=null,this._multi=new Set,this._selectMode=!1,this._find="",this._findIndex=0,this._autoFit=!0,this._fitted=!1)}_values(e){if("now"===this._period){const t=this._deviceKind();return new Map(e.map(e=>[e.stat_consumption,this.hass?Te(this.hass,e.stat_rate,t):null]))}const t=this._energy?.energy??{};return new Map(e.map(e=>[e.stat_consumption,t[e.stat_consumption]??null]))}_waterUnit(){return this._energy?.water_unit??("gal"===this.hass?.config?.unit_system?.volume?"gal":"L")}_gasUnit(){return e=this.hass,t=this._energy?.gas_unit,t&&!js(t)?t:"gal"===e?.config?.unit_system?.volume?"ft³":"m³";var e,t}_gasMixed(e){return"gas"!==this._deviceKind()||"now"===this._period?new Set:function(e,t){const s=new Set;for(const r of ye(e)){const e=t(r.stat);null!==e&&r.children.some(s=>(t(s.stat)??e)!==e)&&s.add(r.stat)}return s}(e,e=>{const t=this._info(e)?.unit;return t?js(t):null})}_formatValue(e,t,s){const r=this._deviceKind(),n="now"===this._period,i="gas"===r&&!n,o=i?this.draftSources.filter(e=>"gas"===e.type&&"string"==typeof e.stat_energy_from).map(e=>e.stat_energy_from):[],a=i?this.draftOf("gas").map(e=>e.stat_consumption):[];return Zs({hass:this.hass,kind:r,now:n,waterUnit:this._waterUnit(),gasUnit:this._gasUnit(),unitOf:e=>this._info(e)?.unit,isMeter:e=>a.includes(e)||this.draftSources.some(t=>t.stat_energy_from===e),gasSources:o,gasDevices:a},e,t,s)}_draftState(e){const t=[this._snapshot,this._changes],s=this._draftMemo.get(e);if(s&&s.key.every((e,s)=>e===t[s]))return s.value;const r=this._snapshot?.prefs,n=Gt({electricity:r?.device_consumption,water:r?.device_consumption_water,gas:r?.device_consumption_gas}[e]??[],this._snapshot?.groups?.[e]??[],this._changes,e,r?.energy_sources??[]);return this._draftMemo.set(e,{key:t,value:n}),n}draftOf(e){return this._draftState(e).devices}groupsOf(e){return this._draftState(e).groups}get _groups(){return this._hasDevices()?this.groupsOf(this._tab):[]}get draft(){return this._hasDevices()?this.draftOf(this._tab):[]}_gasDevices(){return!0===this._snapshot?.gas_devices_supported}_hasDevices(e=this._tab){return"gas"!==e||this._gasDevices()}_deviceKind(){return function(e,t=!1){return"water"===e||"gas"===e&&t?e:"electricity"}(this._tab,this._gasDevices())}_kind(){return Ye(this._deviceKind())}_allDevices(){const e=this._deviceKind(),t=["electricity","water","gas"].filter(t=>t!==e);return[e,...t].flatMap(e=>this.draftOf(e))}_meterSuffix(){const e=this._deviceKind();return this._t("water"===e?"water_suffix":"gas"===e?"gas_suffix":"energy_suffix")}_flowCandidates(){const e=this._snapshot;return("gas"===this._deviceKind()?e?.gas_flow_candidates:e?.flow_candidates)??[]}_candidates(e=this._tab){const t=this._snapshot;return{electricity:t?.candidates,water:t?.water_candidates,gas:t?.gas_candidates}[e]??[]}_allCandidates(){return[...this._candidates("electricity"),...this._candidates("water"),...this._candidates("gas")]}get draftSources(){const e=this._snapshot?.prefs;return et(e?.energy_sources??[],this._changes,e?.device_consumption??[])}_canUseHomeMeter(e){const t=void 0===e||!this.draft.find(t=>t.stat_consumption===e)?.included_in_stat;return t&&!0===this._snapshot?.home_supported&&"electricity"===this._tab&&!this.draftSources.some(e=>"home"===e.type)}_home(){if("electricity"!==this._tab)return null;if("now"!==this._period)return this._energy?.home??null;const e=this.hass?function(e,t){const s=t.find(e=>"home"===e.type)?.stat_rate;return"string"==typeof s?De(e,s):null}(this.hass,this.draftSources):null;if(null===e)return null;const t=this.draft,s=this._values(t);return{value:e,basis:"measured",stale:null,untracked:(r=we(t),n=s,i=e,null===i?null:i-r.reduce((e,t)=>e+(n.get(t.stat)??0),0))};var r,n,i}_missingFor(e,t,s=this._values(t)){const r=we(t);return e===us?null!=this._home()?.value?function(e,t){return e.filter(e=>null===(t.get(e.stat)??null)).map(e=>e.stat)}(r,s):[]:function(e,t){const s=new Map;for(const r of ye(e)){if(null===(t.get(r.stat)??null))continue;const e=r.children.filter(e=>null===(t.get(e.stat)??null)).map(e=>e.stat);e.length&&s.set(r.stat,e)}return s}(r,s).get(e)??[]}_untrackedText(e,t,s,r){const n=null==t?this._t("none"):this._formatValue(t,e===us?void 0:e),i=null==t?null:this._missingText(this._missingFor(e,s,r),s);return{value:n,text:i?`${n} · ${i.text}`:n,title:i?.title??null,hint:i?.text??null}}_missingText(e,t){return function(e,t){return e.length?{text:1===e.length?t("untracked_without_one",{name:e[0]}):t("untracked_without_many",{count:String(e.length)}),title:t("untracked_missing_title",{names:e.join(", ")})}:null}(e.map(e=>this._name(e,t)),(e,t)=>this._t(e,t))}_restMissing(e,t,s){const r=s.find(t=>t.stat_consumption===e);return null!==t&&r&&this._isRest(e)?this._missingText(this._missingFor(at(r),s),s):null}_info(e){return this._snapshot?.stats[e]??this._allCandidates().find(t=>t.stat===e)??this._snapshot?.power_candidates?.find(t=>t.stat===e)??this._snapshot?.flow_candidates?.find(t=>t.stat===e)??this._snapshot?.gas_flow_candidates?.find(t=>t.stat===e)}_name(e,t=this._allDevices()){const s=this._allCandidates(),r={...this._snapshot?.stats,...Object.fromEntries(s.map(e=>[e.stat,e]))};return function(e,t,s,r=new Set){const n=t.find(t=>t.stat_consumption===e),i=s[e];return n?.name||(r.has(e)?i?.energy_entity_name:null)||i?.energy_name||i?.name||e}(e,t,r,this._ambiguous(r))}_ambiguous(e){const t=!0===this._snapshot?.entity_part_when_distinct,s=Ae(this.draftOf("electricity"),e,t),r=Ae(this.draftOf("water"),e,t),n=Ae(this.draftOf("gas"),e,t);return new Set([...s,...r,...n])}_issues(){const e=this._validation?.issues??this._snapshot?.issues??[];return"now"===this._period?e:[...e,...this._energy?.issues??[]]}_suggestions(){const e=[this._snapshot,this._changes,this._ignored,this._tab],t=this._suggestionMemo;if(t&&t.key.every((t,s)=>t===e[s]))return t.value;const s=ze(this.draft,this._snapshot?.child_pairs??[],this._ignored,this._deviceKind());return this._suggestionMemo={key:e,value:s},s}_suggestionFor(e){return this._suggestions().find(t=>t.stat===e)}_applySuggestion(e){this._change(this._suggestionChange(e))}_suggestionChange(e){return{type:"move",stat:e.stat,parent:e.parent,...this._kind()}}_applyAllSuggestions(){const e=[];for(const t of this._suggestions())if(ze(this.draft,[t],this._ignored,this._deviceKind()).length){const s=this._suggestionChange(t);e.push(s),this._changes=[...this._changes,s]}e.length&&(this._bundle(e),this._validate(),this._loadEnergy())}_suggestGroups(){const e=function(e,t,s,r,n="electricity"){const i=new Set(t.flatMap(e=>e.members)),o=new Set(e.map(e=>e.stat_consumption)),a=[];for(const t of e){const e=t.included_in_stat??null;a.includes(e)||null!==e&&!o.has(e)||a.push(e)}const l=t.map(e=>({parent:e.parent,name:e.name})),u=[];for(const t of a){const o=new Map;for(const r of e){const e=r.stat_consumption,n=s[e]?.area_name;(r.included_in_stat??null)===t&&!i.has(e)&&n&&o.set(n,[...o.get(n)??[],e])}for(const[e,s]of o){const i=r(e).trim();s.length<2||!i||l.some(e=>e.parent===t&&e.name===i)||(l.push({parent:t,name:i}),u.push({type:"create_group",id:xt(),name:i,parent:t,members:s,groups:[],kind:n}))}}return u}(this.draft.filter(e=>!this._isRest(e.stat_consumption)),this._groups,this._snapshot?.stats??{},e=>e,this._deviceKind());0!==e.length?this._changeAll(e):this._showToast(this._t("suggest_groups_none"))}async _ignoreSuggestion(e){if(this.hass)try{const t=await this.hass.callWS({type:`${Tr}/ignore_suggestion`,kind:e.kind,stat:e.stat,parent:e.parent});this._ignored=t.ignored}catch(e){this._showToast(Bs(this.hass,e))}}async _clearIgnored(){if(!this.hass)return;const e=this._tab;try{const t=await this.hass.callWS({type:`${Tr}/clear_suggestions`,kind:e});this._ignored=t.ignored,this._dismissed=this._dismissed.filter(t=>t.kind!==e)}catch(e){this._showToast(Bs(this.hass,e))}}_haIssuesFor(e){return(this._snapshot?.ha_issues??[]).filter(t=>t.stat===e&&t.kind===this._tab)}_powerOnlyGridStats(){return this.draftSources.filter(e=>"grid"===e.type&&!e.stat_energy_from&&!e.stat_energy_to).flatMap(e=>Ge(e))}_badgeTitle(e,t){return[...t.map(e=>this._issueText(e)),...this._haIssuesFor(e).map(t=>Os(this.hass,t,e))].join("\n")}_issuesFor(e){return this._issues().filter(t=>t.stat===e&&(t.kind??"electricity")===this._tab)}_isDismissed(e){return function(e,t){const s=[wr(e)];"solar_above"===e.code&&s.push(wr(e,"needs"));const r=hr[e.code],n=void 0===r?void 0:yr(e)[r];return t.some(t=>t.code===e.code&&t.kind===e.kind&&t.stat===e.stat&&s.includes(t.role??null)&&(void 0===r||void 0!==n&&t[r]===n))}(e,this._dismissed)}get _placed(){return $e(this.draftOf("electricity"),this._places,this._standsIn)}_hintApplies(e){if("returned_energy"===e.code){const e=new Set(this.draftOf("electricity").flatMap(e=>this._snapshot?.solar_counted?.[e.stat_consumption]??[])),t=Object.fromEntries(Object.entries(this._placed).filter(([,e])=>e!==st));return this._hasSolar()&&it(this.draftSources,this.draftOf("electricity"),t).some(t=>!e.has(t))}if("solar_above"===e.code){const t=String(e.data?.solar),s=this._placed[t],r=this.draftOf("electricity");return void 0!==s&&this._setupSolars().includes(t)&&r.some(e=>e.stat_consumption===s)&&(s===e.stat||ke(r,s).includes(e.stat))}if(Sr(e))return Boolean(this.draft.find(t=>t.stat_consumption===e.stat)?.stat_rate);if("power_available"!==e.code)return!0;const t=br(e);if(null===t){const t=this.draft.find(t=>t.stat_consumption===e.stat);return void 0!==t&&!t.stat_rate}const s=Fe(this.draftSources).find(s=>s.stat===e.stat&&s.role===t);return void 0!==s&&!s.stat_rate&&!s.power_config}_hintsFor(e,t){const s=void 0===t?[...this._solarElsewhereHints(e),...this._restHints(e)]:[];return[...this._snapshot?.hints??[],...s].filter(s=>{const r=br(s);return s.stat===e&&s.kind===this._tab&&(void 0===t?null===r:null===r||r===t)&&!this._isDismissed(s)&&this._hintApplies(s)})}_hasDismissedHints(){return(this._snapshot?.hints??[]).some(e=>e.kind===this._tab&&this._isDismissed(e))}_hintText(e){return zr(e,{hass:this.hass,t:(e,t)=>this._t(e,t),name:e=>this._name(e),sensorName:e=>this._sensorName(e),solarName:e=>this._solarName(e),isSolarMeter:e=>this._isSolarMeter(e),dailyMeters:e=>this._meterNames(ss(this._restPrefs(),e,[...this._rests()],e=>this._info(e)).daily??[])})}_meterNames(e){return e.map(e=>{const t=this._name(e);return t===e?e:`${t} (${e})`}).join(", ")}_hintPower(e){if("string"==typeof e.data?.power)return e.data.power;const t=this.draftSources.find(t=>"solar"===t.type&&t.stat_energy_from===e.stat)?.stat_rate;return"string"==typeof t?t:null}_hintReadme(e){return function(e){switch(e.code){case"gross_off":return`${_r}#${"input"===e.data?.cause?mr:pr}`;case"gross_unknown":return`${_r}#${gr}`;case"solar_term_short":case"solar_term_high":return`${_r}#${fr}`;case"solar_above":return`${_r}#${vr}`;default:return null}}(e)}async _dismissHint(e){if(!this.hass||!xr(e))return;const t=wr(e);try{const s=await this.hass.callWS({type:`${Tr}/dismiss_hint`,code:e.code,kind:e.kind,stat:e.stat,...null!==t?{role:t}:{},...yr(e)});this._dismissed=s.dismissed}catch(e){this._showToast(Bs(this.hass,e))}}_openEntitySettings(e){this._close(),this._setupResume=null,this.dispatchEvent(new CustomEvent("hass-more-info",{detail:{entityId:e,view:"settings"},bubbles:!0,composed:!0}))}_openMoreInfo(e){this._close(),this._setupResume=null,this.dispatchEvent(new CustomEvent("hass-more-info",{detail:{entityId:e},bubbles:!0,composed:!0}))}_change(e){this._changeAll([e])}_changeAll(e){this._bundle(e),this._changes=[...this._changes,...e],this._validate(),this._loadEnergy()}_bundle(e){if(e.length>1){const t={};for(const s of e)this._steps.set(s,t)}}async _validate(){const e=++this._validateRequest;if(!this.hass||!this._snapshot||0===this._changes.length)return this._validation=null,null;try{const t=await this.hass.callWS({type:`${Tr}/validate`,base_hash:this._snapshot.hash,changes:this._changes});return e===this._validateRequest&&(this._validation=t),t}catch(t){return e===this._validateRequest&&(this._validation=null),await this._handleError(t),null}}_groupName(e){for(const t of[...this._changes].reverse())if(("create_group"===t.type||"rename_group"===t.type)&&t.id===e){const e=(t.name??"").trim();if(e)return e}return this._groupNames.get(e)??null}_errorText(e){const t=e??{},s=t.translation_placeholders?.stat,r=en.has(t.translation_key??"")&&"string"==typeof s?this._groupName(s):null;return Bs(this.hass,null===r?e:{translation_key:t.translation_key,translation_placeholders:{...t.translation_placeholders,stat:r}})}async _handleError(e){this._showToast(this._errorText(e)),"conflict"===e?.translation_key&&(this._snapshot=null,await this._load())}_undoChange(){const e=this._changes;if(0===e.length)return;const t=this._steps.get(e[e.length-1]);let s=1;for(;void 0!==t&&s<e.length&&this._steps.get(e[e.length-1-s])===t;)s++;this._changes=e.slice(0,e.length-s),this._showToast(this._t("change_undone")),this._validate(),this._loadEnergy()}_changeCount(){return this._validation?.diff.length??this._changes.length}_askDiscard(){this._changeCount()>1?this._dialog={kind:"discard"}:this._discard()}_discard(){this._changes=[],this._validation=null,this._loadEnergy()}async _openConfirm(){const e=this._restAuto(),t={kind:"confirm",result:null,auto:e};this._dialog=t;const s=e.changes.length?await this._check([...this._changes,...e.changes]):await this._validate();this._dialog===t&&(this._dialog=s?{...t,result:s}:null)}async _check(e){if(!this.hass||!this._snapshot)return null;try{return await this.hass.callWS({type:`${Tr}/validate`,base_hash:this._snapshot.hash,changes:e})}catch(e){return await this._handleError(e),null}}async _save(e=[]){if(this.hass&&this._snapshot){this._busy=!0;try{const t=await this.hass.callWS({type:`${Tr}/save`,base_hash:this._snapshot.hash,changes:[...this._changes,...e]});this._dialog=null,this._discard(),this._restSynced(t,this._t(t.backup_id?"saved":"nothing_to_save")),await this._load()}catch(e){this._dialog=null,await this._handleError(e)}finally{this._busy=!1}}}async _openBackups(e){if(this.hass)try{const{backups:t}=await this.hass.callWS({type:`${Tr}/backups`});e&&t.length>0?this._dialog={kind:"restore",backup:t[0],undo:!0}:this._dialog={kind:"backups",entries:t}}catch(e){await this._handleError(e)}}async _restore(e){if(this.hass&&this._snapshot){this._busy=!0;try{const t=await this.hass.callWS({type:`${Tr}/restore`,backup_id:e.id,base_hash:this._snapshot.hash});this._dialog=null,this._discard(),this._restSynced(t,this._t("restored")),await this._load()}catch(e){this._dialog=null,await this._handleError(e)}finally{this._busy=!1}}}async _export(e){if(this.hass)try{const t=await this.hass.callWS({type:`${Tr}/export`,...e?{backup_id:e.id}:{}});on(`energy-flow-mapper-${e?"backup":"settings"}-${nn(e?.created??t.exported)}.json`,t)}catch(e){await this._handleError(e)}}_pickImportFile(){const e=document.createElement("input");e.type="file",e.accept=".json,application/json",e.addEventListener("change",()=>{const t=e.files?.[0];t&&this._readImport(t)}),e.click()}async _readImport(e){if(!this.hass||!this._snapshot)return;let t;try{t=JSON.parse(await e.text())}catch{return void this._showToast(this._t("import_invalid_file"))}const s={kind:"import",file:e.name,document:t,result:null};this._dialog=s;try{const e=await this.hass.callWS({type:`${Tr}/import_check`,base_hash:this._snapshot.hash,document:t});this._dialog===s&&(this._dialog={...s,result:e})}catch(e){if(this._dialog!==s)return;this._dialog=null,await this._handleError(e)}}async _import(e){if(this.hass&&this._snapshot){this._busy=!0;try{const t=await this.hass.callWS({type:`${Tr}/import`,base_hash:this._snapshot.hash,document:e});this._dialog=null,this._discard(),this._restSynced(t,this._t(t.backup_id?"imported":"nothing_to_save")),await this._load()}catch(e){this._dialog=null,await this._handleError(e)}finally{this._busy=!1}}}_showToast(e){this._toast=e,clearTimeout(this._toastTimer),this._toastTimer=setTimeout(()=>{this._toast=null},4e3)}disconnectedCallback(){super.disconnectedCallback(),window.removeEventListener("keydown",this._onKeyDown),window.removeEventListener("dialog-closed",this._onHaDialogClosed),clearTimeout(this._toastTimer),this._resizeObserver?.disconnect(),this._observed=null,this._footerObserver?.disconnect(),this._observedFooter=null}_onViewportResize(){this._autoFit&&this.fit()}_observeViewport(){const e=this._viewport();e!==this._observed&&"undefined"!=typeof ResizeObserver&&(this._resizeObserver??=new ResizeObserver(()=>this._onViewportResize()),this._resizeObserver.disconnect(),e&&this._resizeObserver.observe(e),this._observed=e)}_measureFooter(){const e=this.renderRoot.querySelector(".footer");this.style.setProperty("--efm-footer-height",`${e?.offsetHeight??0}px`)}_observeFooter(){const e=this.renderRoot.querySelector(".footer");"undefined"!=typeof ResizeObserver?e!==this._observedFooter&&(this._measureFooter(),this._footerObserver??=new ResizeObserver(()=>this._measureFooter()),this._footerObserver.disconnect(),e&&this._footerObserver.observe(e),this._observedFooter=e):this._measureFooter()}_canDrop(e){const t=this._dragged;return null!==t&&(!(this._isRest(e)||"device"===t.kind&&this._isRest(t.stat))&&("solar"===t.kind?!e.startsWith(tn)&&null!==this._solarDrop(t.stat,this._solarTarget(e)):e.startsWith(tn)?"device"===t.kind?e.startsWith(`${tn}home:`)&&this._canUseHomeMeter(t.stat):"candidate"===t.kind:"candidate"===t.kind?this._hasDevices()&&!e.startsWith(kt):null!==this._dropPlan(t,e)))}_dropPlan(e,t){const s=this.draft,r=this._groups,n=this._kind(),i=t.startsWith(kt)?r.find(e=>$t(e.id)===t):void 0;if(t.startsWith(kt)&&void 0===i)return null;const o=t===Nr?null:t;if("device"===e.kind){const t=e.stat,a=s.find(e=>e.stat_consumption===t);if(void 0===a)return null;const l=a.included_in_stat??null,u=r.find(e=>e.members.includes(t));if(void 0!==i){if(u?.id===i.id)return null;const e={type:"set_group",stat:t,group:i.id,...n};return i.parent===l?[e]:Se(s,t,i.parent)?[{type:"move",stat:t,parent:i.parent,...n},e]:null}return o===l?u?[{type:"set_group",stat:t,group:null,...n}]:null:Se(s,t,o)?[{type:"move",stat:t,parent:o,...n}]:null}const a=r.find(t=>$t(t.id)===e.stat);if(void 0===a)return null;const l=new Set(r.filter(e=>function(e,t,s){const r=new Set;let n=t;for(;void 0!==n&&!r.has(n.id);){if(n.id===s)return!0;r.add(n.id);const t=n.group;n=e.find(e=>e.id===t)}return!1}(r,e,a.id)).map(e=>e.id)),u=At(r,a.id),c=e=>!u.some(e=>this._isRest(e))&&u.every(t=>Se(s,t,e))&&!r.some(t=>!l.has(t.id)&&t.parent===e&&r.some(e=>l.has(e.id)&&e.name===t.name));return void 0!==i?l.has(i.id)||a.group===i.id?null:i.parent===a.parent?[{type:"set_group",group_id:a.id,group:i.id,...n}]:c(i.parent)?[{type:"move_group",id:a.id,parent:i.parent,group:i.id,...n}]:null:o===a.parent?null!==a.group?[{type:"set_group",group_id:a.id,group:null,...n}]:null:c(o)?[{type:"move_group",id:a.id,parent:o,...n}]:null}_drop(e){const t=this._dragged,s=this._canDrop(e);if(this._dragged=null,this._dropTarget=null,null!==t&&s)if("solar"!==t.kind){if(e.startsWith(tn)){const s=e.slice(4),r=s.indexOf(":"),n=s.slice(r+1);if("device"===t.kind)return void this._change({type:"use_as_home_meter",stat:t.stat});const i=this.diagramLayout().blocks.find(e=>e.id===n&&"source"===e.kind);return void this._assign(s.slice(0,r),t.stat,i?.stat??null)}"candidate"===t.kind?this._addCandidate(t.stat,e===Nr?null:e):this._changeAll(this._dropPlan(t,e)??[])}else this._putSolar(t.stat,this._solarTarget(e))}_dragHandlers(e){return{over:t=>{this._canDrop(e)&&(t.preventDefault(),this._dropTarget=e)},leave:()=>{this._dropTarget===e&&(this._dropTarget=null)},drop:t=>{t.preventDefault(),this._drop(e)}}}_dropClass(e){return`${this._dropTarget===e?"drop":""} ${this._dragged&&this._canDrop(e)?"can-drop":""}`}_endDrag=()=>{this._dragged=null,this._dropTarget=null};_startDrag(e,t){e.dataTransfer?.setData("text/plain",t.stat),e.dataTransfer&&(e.dataTransfer.effectAllowed="move"),"candidate"===t.kind||t.free||this._setDragImage(e),this._dragged=t}_setDragImage(e){const t=e.currentTarget,s=e.dataTransfer;if(!t||!s?.setDragImage)return;const r="touch"===this._pointerType||"pen"===this._pointerType,n=r?Math.max(this._zoom.k,.8):this._zoom.k,i=t.offsetWidth*n,o=t.offsetHeight*n,a=document.createElement("div");a.className="drag-ghost",a.style.cssText=`position:fixed;left:0;top:-${Math.ceil(o)+100}px;width:${i}px;height:${o}px;overflow:hidden;pointer-events:none`;const l=t.cloneNode(!0);l.style.left="0",l.style.top="0",l.style.transform=`scale(${n})`,l.style.transformOrigin="0 0",a.append(l),this.renderRoot.append(a);const u=t.getBoundingClientRect();r?s.setDragImage(a,i/2,o+48):s.setDragImage(a,Math.min(i,Math.max(0,e.clientX-u.left)),Math.min(o,Math.max(0,e.clientY-u.top))),setTimeout(()=>a.remove(),0)}_addCandidate(e,t){const s=this._candidates().find(t=>t.stat===e);this._change({type:"add",stat:e,parent:t,stat_rate:s?.power??null,...this._kind()}),this._selected=e}_assign(e,t,s=null){if("battery"===e)return void(this._dialog={kind:"battery",discharge:t});this._dialog=null;const r="import"===e||"export"===e||"water"===e||"gas"===e;this._change({type:"assign_source",role:e,stat:t,...r&&s?{replace:s}:{}})}_usedInDraft(){const e=new Set;for(const t of[...this.draftOf("electricity"),...this.draftOf("water"),...this.draftOf("gas")])e.add(t.stat_consumption),t.stat_rate&&e.add(t.stat_rate);for(const t of Fe(this.draftSources))e.add(t.stat);for(const t of this.draftSources)for(const s of Ge(t))e.add(s);return e}_freePowerSensors(){const e=this._usedInDraft();return(this._hasDevices()?"electricity"===this._tab?this._snapshot?.power_candidates??[]:this._flowCandidates():[]).filter(t=>!e.has(t.stat))}_meterName(e){return`${this._info(e)?.name||e} ${this._meterSuffix()}`}async _createMeter(e){if(!this.hass)return;const t=this._meterName(e),s=this._tab,r=this._deviceKind(),n=()=>{"integral"===this._dialog?.kind&&this._dialog.stat===e&&(this._dialog=null)};this._busy=!0;try{const i=await this.hass.callWS({type:`${Tr}/create_integral`,power_entity_id:e,name:t,...Ye(r)});n(),await this._load(),this._change({type:"add",stat:i.entity_id,parent:null,stat_rate:i.stat_rate,...Ye(i.kind??r)}),this._tab===s&&(this._selected=i.entity_id),this._showToast(this._t("meter_created",{name:t}))}catch(e){n(),await this._handleError(e)}finally{this._busy=!1}}_openPowerDialog(e,t){let s="single",r="",n="";if("device"===e.kind)r=this.draft.find(t=>t.stat_consumption===e.stat)?.stat_rate??"";else{const t=Fe(this.draftSources).find(t=>t.stat===e.stat&&t.role===e.role),i=t?.power_config??{};Xr(i,"stat_rate_inverted")?(s="inverted",r=Xr(i,"stat_rate_inverted")):Xr(i,"stat_rate_from")||Xr(i,"stat_rate_to")?(s="two",r=Xr(i,"stat_rate_from"),n=Xr(i,"stat_rate_to")):r=Xr(i,"stat_rate")||(t?.stat_rate??"")}const i={kind:"power",target:e,variant:s,first:r,second:n,initial:""};this._dialog={...i,initial:JSON.stringify(this._powerChange(i)),...t?{first:t}:{}}}_powerChange(e){const{target:t,variant:s}=e,r=e.first||null;if("device"===t.kind)return{type:"set_rate",stat:t.stat,stat_rate:r,...this._kind()};const n=t.role;if("consumption"===n||Oe(n))return null;const i=n;if(!Yr.has(n))return{type:"set_source_rate",stat:t.stat,role:i,stat_rate:r};const o="two"===s&&e.second||null;if("two"===s&&null===r!=(null===o))return null;const a=null===r?null:"two"===s?{stat_rate_from:r,stat_rate_to:o}:"inverted"===s?{stat_rate_inverted:r}:{stat_rate:r};return{type:"set_source_rate",stat:t.stat,role:i,power_config:a}}_powerOptions(e){const t="electricity"!==this._tab,s=t?"volume_flow_rate":"power",r=new Set(Object.entries(this.hass?.states??{}).filter(([e,t])=>e.startsWith("sensor.")&&t?.attributes?.device_class===s).map(([e])=>e));for(const e of t?this._flowCandidates():this._snapshot?.power_candidates??[])r.add(e.stat);const n=this._info(e)?.device_id??null,i=this.hass?.entities??{};return[...r].map(e=>({entity_id:e,sameDevice:null!==n&&i[e]?.device_id===n,name:this._sensorName(e)})).sort((e,t)=>Number(t.sameDevice)-Number(e.sameDevice)||e.name.localeCompare(t.name)).map(({entity_id:e,sameDevice:t})=>({entity_id:e,sameDevice:t}))}_sensorName(e){const t=[...this._snapshot?.power_candidates??[],...this._snapshot?.flow_candidates??[],...this._snapshot?.gas_flow_candidates??[]].find(t=>t.stat===e);return String(this.hass?.states[e]?.attributes.friendly_name??"")||t?.name||this._info(e)?.name||e}_openSum(e){this._resetSumCheck(),this._setSum("group"in e?{kind:"sum",group:e.group,origin:null,added:[],picking:!1}:{kind:"sum",group:null,origin:e.origin,added:[e.origin],picking:!1})}_setSum(e){const t={...e};if(delete t.error,this._dialog=t,t.named)return;const s=this._sumContext(),{all:r}=tr(s,t),n=!1===t.replace?null:ir(s,r),i=null===n?void 0:this.draft.find(e=>e.stat_consumption===n)?.name,o=null!==t.group?this._groups.find(e=>e.id===t.group)?.name??"":this._name(t.origin??"",this.draft);this._renameValue=i||`${o} ${this._meterSuffix()}`}_entityNamed(e){const t=e.trim().toLowerCase();return""!==t&&Object.values(this.hass?.states??{}).some(e=>String(e.attributes.friendly_name??"").trim().toLowerCase()===t)}_isSolarMeter(e){return or(this.draftSources,e)}_sumContext(){return{rests:"electricity"===this._tab?this._rests():new Set,hass:this.hass,t:(e,t)=>this._t(e,t),tab:this._tab,kind:this._deviceKind(),devices:this.draft,groups:this._groups,sources:this.draftSources,savedSources:this._snapshot?.prefs.energy_sources??[],inputs:this._snapshot?.inputs??{},solarHolds:this._snapshot?.solar_holds??{},info:e=>this._info(e)}}_resetSumCheck(){this._sumSession++,this._sumCheck={evidence:{},failed:[],pending:[]}}async _checkSum(e){if(!this.hass)return;const t=this._sumSession;this._sumCheck={...this._sumCheck,pending:[...this._sumCheck.pending,...e]};const s={};if("electricity"===this._tab)for(const t of e){const e=this.draft.find(e=>e.stat_consumption===t)?.stat_rate;"string"==typeof e&&""!==e&&(s[t]=e)}let r=null;try{r=await this.hass.callWS({type:`${Tr}/daily_check`,stats:e,...Object.keys(s).length?{power:s}:{}})}catch{r=null}if(t!==this._sumSession)return;const n=this._sumCheck,i=n.pending.filter(t=>!e.includes(t));if(null==r||r.unknown)return void(this._sumCheck={...n,pending:i,failed:[...n.failed,...e]});const o=Object.fromEntries(e.map(e=>[e,r.evidence?.[e]??Ks]));this._sumCheck={...n,pending:i,evidence:{...n.evidence,...o}}}_sumRateName(e){const t="electricity"!==this._deviceKind(),s=` ${this._meterSuffix()}`;return`${e.endsWith(s)?e.slice(0,-s.length):e} ${this._t(t?"flow_suffix":"power_suffix")}`}_restPrefs(){return{energy_sources:this.draftSources,device_consumption:this.draftOf("electricity")}}_rests(){return new Set(Xt(this._snapshot?.rest,this.draftOf("electricity")))}_isRest(e){return"electricity"===this._tab&&this._rests().has(e)}_withRest(){return"electricity"!==this._tab?new Set:new Set(ht(this._restPrefs(),[...this._rests()]).keys())}_restParentName(e){return e===us?this._t("home"):this._name(e,this.draftOf("electricity"))}_restPowerName(e){return`${e} ${this._t("rest_power_suffix")}`}_offersRest(e){return"electricity"===this._tab&&!this._rests().has(e)&&this.draft.some(t=>t.included_in_stat===e)}_restEntry(e,t){const s=[this._restPrefs(),e,[...this._rests()],e=>this._info(e)],r=rs(...s),n=null===r?null:this._t(Yt[r],{meters:this._meterNames(ss(...s).daily??[])});return B`<button
        class="rest-create"
        ?disabled=${null!==n}
        title=${n??U}
        @click=${()=>this._openRest(e)}
      >
        ${this._t(t)}
      </button>
      ${null!==n?B`<p class="hint rest-reason">${n}</p>`:U}`}_openRest(e){this._resetSumCheck(),this._renameValue=`${this._restParentName(e)} ${this._t("rest_suffix")}`,this._dialog={kind:"rest",parent:e}}async _createRest(e){if(!this.hass)return;const t=this._renameValue.trim(),s=e.parent,r=this._sumSession;this._busy=!0;try{const e=await this.hass.callWS({type:`${Tr}/create_rest_device`,parent:s,name:t,power_name:this._restPowerName(t)});"rest"===this._dialog?.kind&&this._sumSession===r&&(this._dialog=null),await this._load();const n=e.entity_id;this._change({type:"add",stat:n,parent:s===us?null:s,...e.stat_rate?{stat_rate:e.stat_rate}:{},...Ye("electricity")}),"electricity"===this._tab&&(this._selected=n),this._showToast(this._t("rest_created",{name:t}))}catch(e){const t=this._dialog;"rest"===t?.kind&&this._sumSession===r?this._dialog={...t,error:this._errorText(e)}:await this._handleError(e)}finally{this._busy=!1}}async _addRestPower(e){if(!this.hass)return;const t=this._restPowerName(this._name(e,this.draftOf("electricity")));this._busy=!0;try{const s=await this.hass.callWS({type:`${Tr}/add_rest_power`,stat:e,name:t});"actions"===this._dialog?.kind&&this._dialog.stat===e&&(this._dialog=null),await this._load(),this._change({type:"set_rate",stat:e,stat_rate:s.stat_rate,...Ye("electricity")}),this._showToast(this._t("rest_power_added",{name:t}))}catch(e){await this._handleError(e)}finally{this._busy=!1}}_restAuto(){return function(e,t,s,r){const n=e.device_consumption??[],i=new Set(n.map(e=>e.stat_consumption)),o=new Set(_t(e,r)),a=[],l=[];for(const u of new Set(n.map(e=>e.stat_consumption))){if(!r.includes(u))continue;const n=ns(u,t,s);o.has(u)||null!==n&&!i.has(n)?a.push(u):is(e,u,r)&&l.push(u)}return{changes:[...a.map(e=>({type:"remove",stat:e})),...l.map(e=>({type:"set_rate",stat:e,stat_rate:null}))],removed:a,power:l}}(this._restPrefs(),this._snapshot?.prefs.device_consumption??[],this._changes,[...this._rests()])}_renderRestAuto(e){if(!e?.changes.length)return U;const t=this.draftOf("electricity"),s=e=>this._name(e,t),r=e=>{const r=t.find(t=>t.stat_consumption===e),n=r?at(r):us;return n===us?this._t("rest_auto_power_removed_home",{name:s(e)}):this._t("rest_auto_power_removed",{name:s(e),parent:this._restParentName(n)})};return B`<ul class="rest-auto">
      ${e.removed.map(e=>B`<li>${this._t("rest_auto_removed",{name:s(e)})}</li>`)}
      ${e.power.map(e=>B`<li>${r(e)}</li>`)}
    </ul>`}_restSynced(e,t){this._restFailed=Array.isArray(e.rest_failed)?e.rest_failed:[];const s=this._restFailed,r=[t,1===s.length?this._t("rest_sync_failed",{name:this._name(s[0])}):s.length>1?this._t("rest_sync_failed_many",{count:String(s.length)}):null].filter(Boolean).join(" ");r&&this._showToast(r)}async _retryRestSync(){if(this.hass){this._busy=!0;try{const e=await this.hass.callWS({type:`${Tr}/retry_rest_sync`});this._restSynced(e,null),0===this._restFailed.length&&this._showToast(this._t("rest_sync_done")),await this._load()}catch(e){await this._handleError(e)}finally{this._busy=!1}}}async _deleteRestHelpers(e,t=!1){if(!this.hass)return;const s=this._name(e);this._busy=!0;try{await this.hass.callWS({type:`${Tr}/delete_rest_helpers`,stat:e,...t?{power:!0}:{}}),"untracked"===this._dialog?.kind&&(this._dialog=null),t||(this._restFailed=this._restFailed.filter(t=>t!==e)),this._showToast(this._t(t?"rest_power_helper_deleted":"rest_helpers_deleted",{name:s})),await this._load()}catch(e){await this._handleError(e)}finally{this._busy=!1}}_restPowerLost(e){const t=this._snapshot?.prefs,s={energy_sources:t?.energy_sources??[],device_consumption:t?.device_consumption??[]};return is(s,e,Xt(this._snapshot?.rest,s.device_consumption))&&is(this._restPrefs(),e,[...this._rests()])}_restHints(e){if("electricity"!==this._tab)return[];const t=this._snapshot?.rest,s=new Set(this.draftOf("electricity").map(e=>e.stat_consumption)),r=(t,s)=>({code:t,stat:e,kind:"electricity",data:s}),n=[],i="removed_outside"!==e&&"unsaved"!==e?t?.[e]:void 0;void 0!==i&&!Array.isArray(i)&&i.problem&&s.has(e)&&n.push(r("rest_problem",{problem:i.problem,parent:i.parent})),void 0!==i&&!Array.isArray(i)&&s.has(e)&&this._restPowerLost(e)&&n.push(r("rest_power_lost",{parent:i.parent}));const o=this.draftOf("electricity").find(t=>t.stat_consumption===e)?.stat_rate;if(void 0!==i&&!Array.isArray(i)&&i.power_unused&&i.power&&o!==i.power&&n.push(r("rest_power_unused",{power:i.power})),e===us){const e=Array.isArray(t?.removed_outside)?t.removed_outside:[],i=Array.isArray(t?.unsaved)?t.unsaved:[];n.push(...e.filter(e=>!s.has(e)&&!i.includes(e)).map(e=>r("rest_removed_outside",{rest:e})))}for(const t of this._restFailed)(s.has(t)?t:us)===e&&n.push(r("rest_sync_failed",{rest:t}));return n}async _createSum(e){if(!this.hass)return;const t=this._renameValue.trim(),s=this.draft,r=this._groups,n=this._sumContext(),{all:i}=tr(n,e),o=sr(n,e),a=null!==e.group?r.find(t=>t.id===e.group)?.group??null:null,l=null!==e.group?r.filter(t=>t.group===e.group).map(e=>e.id):[],u=new Set(l.flatMap(e=>At(r,e))),c=i.filter(e=>s.some(t=>t.stat_consumption===e)&&!u.has(e)),{rates:d}=nr(n,i),_=lr(n,i,ar(n,i)).filter(t=>e.grossOk?.includes(t)),h=!1===e.replace?null:ir(n,i),p=null!==e.group?a:r.find(e=>e.members.includes(h??""))?.id??null,m=this._tab,g=this._deviceKind(),f=this._kind(),v=this._sumSession;this._busy=!0;try{const e=await this.hass.callWS({type:`${Tr}/create_sum_meter`,kind:g,name:t,entity_ids:i,...d.length?{rate_entity_ids:d,rate_name:this._sumRateName(t)}:{},..._.length?{gross_ok:_}:{}});"sum"===this._dialog?.kind&&this._sumSession===v&&(this._dialog=null),await this._load();const s=e.entity_id,r=l.map(e=>({type:"move_group",id:e,parent:s,...f})),n=(null!==h?this._replaceSteps(h,s,e.stat_rate,p,r,g):[]).map(e=>"add"===e.type&&void 0!==e.name?{...e,name:t}:e);this._changeAll(n.length?n:[{type:"add",stat:s,parent:o,...e.stat_rate?{stat_rate:e.stat_rate}:{},...f},...null!==a?[{type:"set_group",stat:s,group:a,...f}]:[],...r,...c.map(e=>({type:"move",stat:e,parent:s,...f}))]),this._tab===m&&(this._selected=s),this._showToast(this._t("sum_created",{name:t}))}catch(e){const t=this._dialog;"sum"===t?.kind&&this._sumSession===v?this._dialog={...t,error:this._errorText(e)}:await this._handleError(e)}finally{this._busy=!1}}_replace(e,t,s=null){const r=this._groups.find(t=>t.members.includes(e))?.id??null,n=this._replaceSteps(e,t,s,r);0!==n.length&&(this._changeAll(n),this._selected=t)}_replaceSteps(e,t,s,r,n=[],i=this._deviceKind(),{devices:o,groups:a}=this._draftState(i)){const l=Ye(i),u=function(e,t,s,r,n){const i=e.find(e=>e.stat_consumption===s);if(void 0===i||s===r)return[];const o=Ye(n.kind),a=e.filter(e=>e.included_in_stat===s&&e.stat_consumption!==s).map(e=>e.stat_consumption);return[{type:"add",stat:r,parent:i.included_in_stat??null,...i.name?{name:i.name}:{},...n.newRate?{stat_rate:n.newRate}:{},...o},...null!==t?[{type:"set_group",stat:r,group:t,...o}]:[],...a.map(e=>({type:"move",stat:e,parent:r,...o})),{type:"remove",stat:s,...o}]}(o,r,e,t,{kind:i,newRate:s});if(0===u.length)return[];const c=a.filter(t=>t.parent===e&&null===t.group).map(e=>({type:"move_group",id:e.id,parent:t,...l})),d=u.findIndex(e=>"move"===e.type||"remove"===e.type);return u.splice(d,0,...n,...c),u}_hasSolar(){return this.draftSources.some(e=>"solar"===e.type&&!!e.stat_energy_from)}_setupSolars(){return this.draftSources.filter(e=>"solar"===e.type&&"string"==typeof e.stat_energy_from&&""!==e.stat_energy_from).map(e=>e.stat_energy_from)}_offersSolarSetup(e){return"electricity"===this._tab&&this._hasSolar()&&!this._isRest(e)&&this.draft.some(t=>t.stat_consumption===e)}_openSolarSetup(e,t,s=!1){this._sumSession++;const r=this._setupResume;this._setupResume=null,null===r||r.stat!==e?this._dialog=t?{kind:"solar",stat:e,solar:t,...s?{place:!0}:{}}:{kind:"solar",stat:e}:this._dialog={...r}}async _onSolarCreated(e,t){const{stat:s,entity_id:r,name:n,old:i,above:o}=t,a="electricity";this._busy=!0;const l=[i,...o.map(e=>this._name(e.stat,this.draftOf(a)))];try{const u=this._dialog;(u===e||"solar"===u?.kind&&u.stat===s)&&(this._dialog=null),await this._load();let c=this._draftState(a);const d=[],_=[],h=[t,...o];for(const{stat:e,entity_id:t}of h)this._standsIn.set(t,e);for(const{stat:e,entity_id:t,stat_rate:s}of h){const r=c.groups.find(t=>t.members.includes(e))?.id??null,n=this._replaceSteps(e,t,s,r,[],a,c);n.length&&(c=Gt(c.devices,c.groups,n,a),d.push(...n),_.push(e))}d.length&&(_.some(e=>this._dialogOf(e))&&this._close(),this._changeAll(d),this._tab===a&&_.includes(s)&&(this._selected=r));const p=h.flatMap((e,t)=>_.includes(e.stat)?[t]:[]),m=h.flatMap((e,t)=>p.includes(t)?[]:[this._t("solar_setup_created_only",{name:t?this._name(e.entity_id,this.draftOf(a)):n,old:l[t]})]);p.length&&m.unshift(o.length?this._t("solar_setup_done_above",{names:p.map(e=>l[e]).join(", ")}):this._t("solar_setup_done",{name:n,old:i})),this._showToast(m.join(" "))}catch(e){await this._handleError(e)}finally{this._busy=!1}}_dialogOf(e){const t=this._dialog;return null!==t&&("power"===t.kind?"device"===t.target.kind&&t.target.stat===e:"sum"===t.kind?tr(this._sumContext(),t).all.includes(e):"stat"in t&&t.stat===e)}async _onSolarFailed(e){this._busy=!0;try{await this._handleError(e)}finally{this._busy=!1}}_freeCandidates(e=this._search){const t=this._usedInDraft();return e=e.trim().toLowerCase(),this._candidates().filter(s=>!t.has(s.stat)&&(!e||[s.name,s.stat,s.area_name,s.device_name].some(t=>t?.toLowerCase().includes(e))))}updated(e){if(e.has("_changes")&&this._keepDraft(),!this._fitted&&this._autoFit&&this._snapshot&&(this._fitted=this.fit()),this._observeViewport(),this._observeFooter(),"power"===this._dialog?.kind)for(const e of this.renderRoot.querySelectorAll("select.power-picker"))e.value=e.dataset.value??"";if(!e.has("_dialog"))return;const t=this.renderRoot.querySelector("dialog");t&&(this._dialog&&!t.open?t.showModal?.():!this._dialog&&t.open&&t.close?.())}_reload(){this._snapshot=null,this._loadError=null,this._load()}render(){return B`
      <div class="header">
        ${this.narrow?B`<button
              class="icon"
              aria-label=${this._t("menu")}
              @click=${()=>this.dispatchEvent(new Event("hass-toggle-menu",{bubbles:!0,composed:!0}))}
            >
              ${Vt("menu")}
            </button>`:U}
        <h1>${this._t("title")}</h1>
        ${this.narrow?B`<button
              class="icon"
              aria-label=${this._t("more")}
              @click=${()=>this._dialog={kind:"menu"}}
            >
              ${Vt("dots")}
            </button>`:B`<div class="header-actions">
              <button ?disabled=${!this._snapshot} @click=${()=>this._openBackups(!0)}>
                ${Vt("undo")} ${this._t("undo")}
              </button>
              <button ?disabled=${!this._snapshot} @click=${()=>this._openBackups(!1)}>
                ${Vt("history")} ${this._t("backups")}
              </button>
              <button
                class="icon"
                aria-label=${this._t("reload")}
                title=${this._t("reload")}
                @click=${()=>this._reload()}
              >
                ${Vt("refresh")}
              </button>
            </div>`}
      </div>
      ${this._renderBody()} ${this._renderFooter()} ${this._renderDialog()}
      ${this._toast&&!this._dialog?this._renderToast():U}
    `}_renderToast(){const e=!this._dialog&&(this._changes.length>0||this._multi.size>0);return B`<div class="toast ${e?"over-footer":""}" role="status">${this._toast}</div>`}_renderBody(){return this._loadError?B`<div class="message error">${this._t("load_failed")}<br />${this._loadError}</div>`:this._snapshot?B`
      <div class="tabs" role="tablist" aria-label=${this._t("tabs_label")}>
        ${Wr.map(e=>B`<button
            role="tab"
            class=${this._tab===e?"active":""}
            aria-selected=${String(this._tab===e)}
            data-tab=${e}
            @click=${()=>this.setTab(e)}
          >
            ${Vt("water"===e?"water":"gas"===e?"fire":"flash")} ${this._t(`tab_${e}`)}
          </button>`)}
      </div>
      ${this._news?this._renderNews():U}
      <div
        class="content ${this.narrow?"narrow":""} ${!this.narrow&&this._freeCollapsed?"free-collapsed":""} ${this._changes.length||this._multi.size||this._selectMode?"above-footer":""}"
      >
        ${this.narrow?U:B`<aside class="column free">
              ${this._freeCollapsed?this._renderFreeStrip():this._renderCandidates(!0)}
            </aside>`}
        <main class="column main">
          ${this._renderDiagram()}
        </main>
        ${this.narrow?U:B`<aside class="column details">${this._renderDetails()}</aside>`}
      </div>
    `:B`<div class="message">${this._t("loading")}</div>`}_checkNews(e){null===this._news&&(this._news=function(e,t){return t&&e!==Kt}(ln(Jt),e),e||un(Jt,Kt))}_renderNews(){const e=()=>{un(Jt,Kt),this._news=!1};return B`<p class="news" role="note">
      <span
        ><strong>${this._t("news_title",{version:Kt})}</strong> ${this._t("news_text")}
        <a href=${Qt} target="_blank" rel="noreferrer" @click=${e}>${this._t("news_details")}</a></span
      >
      <button class="icon" aria-label=${this._t("close")} title=${this._t("close")} @click=${e}>✕</button>
    </p>`}diagramLayout(){const e=this.draft,t=we(e),s=this._values(e),r=Pe(t,s);for(const e of this._gasMixed(t))r.set(e,null);const n=this._home();null!=n?.value&&r.set(us,n.untracked);const i=Fe(this.draftSources,this._tab);return ys(Bt(t,this._groups),i,s,r,this._collapsed,"water"===this._tab?_s:"gas"===this._tab?hs:this._snapshot?.home_supported?ps:ds,!0,this._orientation,null!=n?.value,this._solarRows(i),this._withRest())}_solarRows(e){const t=new Map;if("electricity"!==this._tab)return t;for(const[s,r]of nt(this.draftSources,this.draft,this._placed))t.set(s,r.flatMap(t=>e.filter(e=>e.stat===t&&"production"===e.role)));return t}_freeSolarStats(e=!1){return e||"electricity"===this._tab?it(this.draftSources,this.draftOf("electricity"),this._placed):[]}_solarDrop(e,t){return"electricity"!==this._tab||this._isRest(t)?null:function(e,t,s,r,n,i){return t===st?r[e]===st?null:"place":t!==e&&"solar"!==i[t]&&r[e]!==t&&s.some(e=>e.stat_consumption===t)?(n[t]??[]).includes(e)?"place":"setup":null}(e,t,this.draft,this._placed,this._snapshot?.solar_counted??{},this._snapshot?.solar_holds??{})}_solarName(e){return Fe(this.draftSources).find(t=>t.stat===e&&"production"===t.role)?.name||this._name(e)}_solarElsewhereHints(e){if("electricity"!==this._tab)return[];const t=function(e,t,s,r){const n=new Map;for(const[r,i]of nt(e,t,s))for(const e of i)n.set(e,r);const i=(e,s)=>e===s||ke(t,e).includes(s),o=new Map;for(const e of t){const t=e.stat_consumption,s=(r[t]??[]).filter(e=>n.has(e)&&!i(n.get(e),t)).map(e=>({solar:e,placedAt:n.get(e)}));s.length&&o.set(t,s)}return o}(this.draftSources,this.draft,this._placed,this._snapshot?.solar_counted??{}).get(e);return(t??[]).map(({solar:t,placedAt:s})=>({code:"solar_elsewhere",stat:e,kind:"electricity",data:{solar:t,placed_at:s}}))}_solarTarget(e){return e===Nr?st:e}_putSolar(e,t){"place"===this._solarDrop(e,t)?this._placeSolar(e,t):this._openSolarSetup(t,e,!0)}async _placeSolar(e,t){if(this.hass)try{const s=await this.hass.callWS({type:`${Tr}/place_solar`,solar:e,stat:t});this._places=s.places,this._showToast(null===t?this._t("solar_block_removed",{solar:this._solarName(e)}):t===st?this._t("solar_block_at_home",{solar:this._solarName(e)}):this._t("solar_block_placed",{solar:this._solarName(e),device:this._name(t)})),await this._refreshHints()}catch(e){this._showToast(Bs(this.hass,e))}}async _refreshHints(){try{const e=await this.hass.callWS({type:`${Tr}/get`});this._snapshot&&e.hash===this._snapshot.hash&&(this._snapshot={...this._snapshot,hints:e.hints})}catch{}}_cssColor(e,t="#888888"){const s=/^var\((--[^,)]+)(?:,\s*([^)]+))?\)$/.exec(e.trim());if(!s)return e;return getComputedStyle(this).getPropertyValue(s[1]).trim()||s[2]?.trim()||t}_exportBlock(e,t,s,r){const n=t?.querySelector(".node-name")?.textContent?.trim()??"",i=[...t?.querySelectorAll(".sub")??[]].map(e=>e.textContent?.trim()??"").filter(Boolean),o=Boolean(t?.querySelector(".badge")),a=Boolean(t?.querySelector(".hint-mark"));if("device"===e.kind){const t=e.stat,r=s.find(e=>e.stat_consumption===t),n=r?this._values([r]).get(t)??null:null;return{block:e,title:this._name(t,s),sub:null===n?null:this._formatValue(n,t),area:[this._restMissing(t,n,s)?.text,this._info(t)?.area_name].filter(Boolean).join(" · ")||null,color:this._cssColor("var(--primary-color, #03a9f4)"),warn:o,info:a,hidden:this._collapsed.has(t)?e.node?.children.length??0:0,mark:this._typeMarks&&this._info(t)?.stat_type?(l=this._info(t).stat_type,Wt[l]):null}}var l;if("group"===e.kind){const t=r.get(e.id)??null,s=null===t?null:this._formatValue(t,void 0,At(this._groups,e.group.id)),n=this._collapsed.has(e.id)?[this._devicesText(e.group.id),s]:[s];return{block:e,title:e.group.name,sub:n.filter(Boolean).join(" · ")||null,area:null,color:this._cssColor(sn),warn:!1}}if("solar"===e.kind)return{block:e,title:this._roleLabel("production"),sub:this._sourceValueText(e),area:this._solarName(e.stat),color:this._cssColor(cs.production),warn:!1};const u="source"===e.kind||"placeholder"===e.kind?cs[e.role??""]??"var(--divider-color, #e0e0e0)":"var(--secondary-text-color, #727272)";if("untracked"===e.kind){const t=this._untrackedText(e.stat,r.get(e.id),s);return{block:e,title:n,sub:t.value,area:t.hint,color:this._cssColor(u),warn:o}}if("source"===e.kind&&e.stat)return{block:e,title:n,sub:this._sourceValueText(e),area:e.source?.name||this._name(e.stat),color:this._cssColor(u),warn:o,info:a};const c="home"===e.kind&&null!=this._home()?.stale;return{block:e,title:n,sub:i.join("\n")||null,area:null,color:this._cssColor(u),warn:o,named:c}}async _saveImage(e){if(!this._exporting){this._exporting=!0;try{await this._writeImage(e)}finally{this._exporting=!1}}}async _writeImage(e){const t=this.diagramLayout(),s=new Map(t.blocks.map(e=>[e.id,e])),r=this.draft,n=[...this.shadowRoot?.querySelectorAll(".canvas > .block")??[]],i=new Map(t.edges.map(e=>[e.to,e.power]));let o=t.blocks.map((e,t)=>this._exportBlock(e,n[t],r,i));e&&(o=function(e,t,s=t){const r=wt(e,"device"),n=wt(e,"group");return e.map(e=>{const i=r.get(e);if(void 0!==i)return{...e,title:t(i),area:null};const o=n.get(e);return void 0!==o?{...e,title:s(o),area:null}:e.named?{...e,sub:null,area:null}:{...e,area:null}})}(o,e=>this._t("export_device",{n:String(e)}),e=>this._t("export_group",{n:String(e)})));const a=Math.max(0,...t.edges.map(e=>e.power??0)),l=t.edges.flatMap(e=>{const t=s.get(e.from),r=s.get(e.to);if(!t||!r)return[];const n=ks(e.power,a),i=xs(n);return[{d:$s(t,r,i.length-1,this._orientation),color:this._cssColor(this._edgeColor(e,s),"#727272"),width:n,dashed:Us(e,t),head:Ss(t,r,i.half,i.length,this._orientation)}]}),u=(new Date).toISOString(),c=[this._t("export_footer",{tab:this._t(`tab_${this._tab}`),period:this._t(`period_${this._period}`),time:Fs(this.hass,u)}),...this._changes.length?[this._t("export_draft")]:[]].join(" · "),d=bt(t,o,l,{theme:{background:this._cssColor("var(--primary-background-color, #fafafa)"),text:this._cssColor("var(--primary-text-color, #212121)"),secondary:this._cssColor("var(--secondary-text-color, #727272)"),card:this._cssColor("var(--card-background-color, #ffffff)"),divider:this._cssColor("var(--divider-color, #e0e0e0)"),group:this._cssColor(sn)},footer:c}),_=vt(t,c);try{const e=await this._toPng(d,_.width,_.height);an(`energy-flow-mapper-${this._tab}-${nn(u).slice(0,10)}.png`,e),this._close()}catch{this._close(),this._showToast(this._t("export_failed"))}}setCoverage(e){this._coverage=e,un(Br,e?"on":"off")}setFreeCollapsed(e){this._freeCollapsed=e,un(Zr,e?"on":"off")}setTypeMarks(e){this._typeMarks=e,un(Or,e?"on":"off")}_typeText(e){const t=this._info(e),s=t?.stat_type;if(!s)return null;const r="external"===s?this._t("type_external"):"helper"===s?this._t("type_helper"):this._t("type_helper_kind",{kind:this._t(`type_${s}`)});return t?.created_helper?`${r} · ${this._t("created_by")}`:r}setOrientation(e){this._orientation=e,un(Fr,e),this._autoFit=!0,this.fit()}_switchButton(e,t,s,r,n){return B`<button
      class="${e} ${t?"active":""}"
      aria-pressed=${String(t)}
      title=${n?this._t(n):U}
      @click=${()=>r(!t)}
    >
      ${this._t(s)}
    </button>`}_viewport(){return this.renderRoot.querySelector(".viewport")}findMatches(e=this._find){const t=e.trim().toLowerCase();if(!t)return[];const s=this.draft;return s.map(e=>e.stat_consumption).filter(e=>[this._name(e,s),e.slice(e.indexOf(".")+1),this._info(e)?.area_name].some(e=>e?.toLowerCase().includes(t)))}setFind(e){this._find=e,this._findIndex=0,this._showMatch()}nextMatch(){const e=this.findMatches().length;e>0&&(this._findIndex=(this._findIndex+1)%e,this._showMatch())}_showMatch(){const e=this.findMatches()[this._findIndex];void 0!==e&&this._reveal(e)}_reveal(e){const t=this.draft,s=this._groups,r=new Set(this._collapsed),n=e=>{let t=s.find(t=>t.members.includes(e));const n=new Set;for(;void 0!==t&&!n.has(t.id);){n.add(t.id),r.delete($t(t.id));const e=t.group;t=s.find(t=>t.id===e)}};n(e);let i=t.find(t=>t.stat_consumption===e)?.included_in_stat;const o=new Set;for(;i&&!o.has(i);)o.add(i),r.delete(i),n(i),i=t.find(e=>e.stat_consumption===i)?.included_in_stat;this._collapsed=r,this._selected=e;const a=this.diagramLayout().blocks,l=a.find(t=>"device"===t.kind&&t.stat===e)??a.find(t=>"source"===t.kind&&t.stat===e),u=this._viewport();if(!l||!u?.clientWidth)return;this._autoFit=!1;const c=Math.min(2.5,Math.max(this._zoom.k,.9));this._zoom={k:c,x:u.clientWidth/2-(l.x+l.w/2)*c,y:u.clientHeight/2-(l.y+l.h/2)*c}}_findClass(e){if(!this._find.trim())return"";const t=this.findMatches();return t.includes(e)?t[this._findIndex]===e?"match current":"match":"dim"}fit(){const e=this._viewport(),t=e?.clientWidth??0,s=e?.clientHeight??0;if(!t||!s)return!1;const{width:r,height:n}=this.diagramLayout(),i=Math.min(1.4,Math.max(.1,Math.min(t/r,s/n)));return this._zoom={k:i,x:(t-r*i)/2,y:Math.max(0,(s-n*i)/2)},!0}zoomAt(e,t,s){const{x:r,y:n,k:i}=this._zoom,o=Math.min(2.5,Math.max(.1,i*s)),a=o/i;this._zoom={k:o,x:e-(e-r)*a,y:t-(t-n)*a}}_zoomCenter(e){this._autoFit=!1;const t=this._viewport();this.zoomAt((t?.clientWidth??0)/2,(t?.clientHeight??0)/2,e)}_local(e){const t=this._viewport()?.getBoundingClientRect();return{x:e.clientX-(t?.left??0),y:e.clientY-(t?.top??0)}}_onWheel(e){e.preventDefault(),this._autoFit=!1;const{x:t,y:s}=this._local(e);this.zoomAt(t,s,Math.exp(.0015*-e.deltaY))}_onPointerDown(e){this._pointerType=e.pointerType||"mouse",e.target.closest?.(".block, button, a")||(e.currentTarget?.setPointerCapture?.(e.pointerId),this._pointers.set(e.pointerId,this._local(e)))}_onPointerMove(e){const t=this._pointers.get(e.pointerId);if(!t)return;this._autoFit=!1;const s=[...this._pointers.values()],r=this._local(e);if(this._pointers.set(e.pointerId,r),1===this._pointers.size)return void(this._zoom={...this._zoom,x:this._zoom.x+r.x-t.x,y:this._zoom.y+r.y-t.y});const n=[...this._pointers.values()],i=e=>Math.hypot(e[0].x-e[1].x,e[0].y-e[1].y),o=e=>({x:(e[0].x+e[1].x)/2,y:(e[0].y+e[1].y)/2}),[a,l]=[o(s),o(n)];this._zoom={...this._zoom,x:this._zoom.x+l.x-a.x,y:this._zoom.y+l.y-a.y},i(s)>0&&this.zoomAt(l.x,l.y,i(n)/i(s))}_onPointerUp(e){this._pointers.delete(e.pointerId)}_renderDiagram(){const e=this.draft,t=this.diagramLayout(),s=new Map(t.blocks.map(e=>[e.id,e])),r=Math.max(0,...t.edges.map(e=>e.power??0)),n=new Map(t.edges.map(e=>[e.to,e.power])),i=this._values(e),o=Pe(we(e),i);for(const t of this._gasMixed(we(e)))o.set(t,null);const a=this._home();null!=a?.value&&o.set(us,a.untracked);const l=we(e).map(e=>i.get(e.stat)).filter(e=>null!=e),u=l.reduce((e,t)=>e+t,0),c=l.length&&u>=0?u:null,{x:d,y:_,k:h}=this._zoom;return B`
      <section class="card diagram-card">
        <div class="card-header">
          <h2>${this._t(this._diagramTitle())}</h2>
          <div class="periods" role="group" aria-label=${this._t("period_label")}>
            ${["now","today","week","month"].map(e=>B`<button
                class=${this._period===e?"active":""}
                aria-pressed=${String(this._period===e)}
                data-period=${e}
                @click=${()=>this.setPeriod(e)}
              >
                ${this._t(`period_${e}`)}
              </button>`)}
          </div>
          ${this._renderToolbar()}
        </div>
        ${this._renderHint()} ${this._renderFind()}
        <div
          class="viewport ${this._dragged?"dragging":""}"
          @wheel=${e=>this._onWheel(e)}
          @pointerdown=${e=>this._onPointerDown(e)}
          @pointermove=${e=>this._onPointerMove(e)}
          @pointerup=${e=>this._onPointerUp(e)}
          @pointercancel=${e=>this._onPointerUp(e)}
        >
          <div
            class="canvas"
            style="width:${t.width}px;height:${t.height}px;transform:translate(${d}px, ${_}px) scale(${h})"
          >
            <svg class="edges" width=${t.width} height=${t.height} aria-hidden="true">
              ${t.edges.map(e=>this._renderEdge(e,s,r))}
            </svg>
            ${t.frames.map(e=>this._renderFrame(e))}
            ${t.blocks.map(t=>this._renderBlock(t,e,c,o,n))}
          </div>
        </div>
      </section>
    `}_renderToolbar(){return this.narrow&&!this._toolsOpen?U:B`<div class="toolbar">
            ${this._suggestions().length>=2?B`<button class="apply-all" @click=${()=>this._applyAllSuggestions()}>
                  ${Vt("lightbulb")} ${this._t("suggestion_apply_all")}
                </button>`:U}
            ${this._hasDevices()?B`${this._switchButton("select-mode",this._selectMode,"select_mode",e=>this.setSelectMode(e),"select_mode_hint")}
                <button class="suggest-groups" @click=${()=>this._suggestGroups()}>${this._t("suggest_groups")}</button>`:U}
            ${"electricity"!==this._tab||null===this._coverageRatio()&&!this._energyLoading()?U:this._switchButton("coverage-toggle",this._coverage,"coverage_toggle",e=>this.setCoverage(e))}
            ${this._hasDevices()?this._switchButton("types-toggle",this._typeMarks,"types_toggle",e=>this.setTypeMarks(e)):U}
            <div class="orientation" role="group" aria-label=${this._t("orientation_label")}>
              ${["horizontal","vertical"].map(e=>B`<button
                  class=${this._orientation===e?"active":""}
                  aria-pressed=${String(this._orientation===e)}
                  @click=${()=>this.setOrientation(e)}
                >
                  ${this._t(`orientation_${e}`)}
                </button>`)}
            </div>
            <button
              class="icon"
              aria-label=${this._t("zoom_out")}
              title=${this._t("zoom_out")}
              @click=${()=>this._zoomCenter(.8)}
            >
              −
            </button>
            <button
              class="icon"
              aria-label=${this._t("zoom_in")}
              title=${this._t("zoom_in")}
              @click=${()=>this._zoomCenter(1.25)}
            >
              +
            </button>
            <button
              @click=${()=>{this._autoFit=!0,this.fit()}}
            >
              ${this._t("fit")}
            </button>
            <button class="export-image" @click=${()=>this._dialog={kind:"export",hideNames:!1}}>
              ${this._t("export_image")}
            </button>
          </div>`}_renderHint(){const e=this._ignored.some(e=>e.kind===this._tab)||this._hasDismissedHints(),t=!this.narrow||this._helpOpen,s=this._energyLoading();return e||t||s?B`<p class="hint">
      ${e?B`<button class="link" @click=${()=>{this._clearIgnored()}}>
            ${this._t("suggestion_show_ignored")}
          </button>`:U}
      ${t?B`${this._t("devices_hint")} ${this._t("sources_hint")} ${this._t("zoom_hint")}`:U}
      ${s?B`<span class="loading">${this._t("energy_loading")}</span>`:U}
    </p>`:U}_renderPhoneToggles(){return this.narrow?B`<button
        class="tools-toggle ${this._toolsOpen?"active":""}"
        aria-expanded=${String(this._toolsOpen)}
        @click=${()=>this._toolsOpen=!this._toolsOpen}
      >
        ${this._t("tools")} ${this._toolsOpen?"▴":"▾"}
      </button>
      <button
        class="help-toggle icon ${this._helpOpen?"active":""}"
        aria-expanded=${String(this._helpOpen)}
        aria-label=${this._t("help")}
        title=${this._t("help")}
        @click=${()=>this._helpOpen=!this._helpOpen}
      >
        ?
      </button>`:U}_renderFind(){const e=this.findMatches(),t=""!==this._find.trim();return B`<div class="find">
      <input
        type="search"
        placeholder=${this._t("find_device")}
        aria-label=${this._t("find_device")}
        .value=${this._find}
        @input=${e=>this.setFind(e.target.value)}
        @keydown=${e=>{"Enter"===e.key&&(e.preventDefault(),this.nextMatch())}}
      />
      ${t?B`<span class="find-count" role="status">
              ${0===e.length?this._t("find_none"):this._t("find_count",{index:Ls(this.hass,this._findIndex+1),count:Ls(this.hass,e.length)})}
            </span>
            ${e.length>1?B`<button class="find-next" @click=${()=>this.nextMatch()}>${this._t("find_next")}</button>`:U}`:U}
      ${this._renderPhoneToggles()}
    </div>`}_edgeColor(e,t){return"untracked"===e.kind?"var(--secondary-text-color)":"solar"===e.kind?cs.production:"source"===e.kind?cs[function(e,t,s){return t.get(e.from===s?e.to:e.from)}(e,t,us)?.role??""]??"var(--secondary-text-color)":"var(--primary-color)"}_renderEdge(e,t,s){return Ws(e,t,s,this._orientation,this._edgeColor(e,t))}_homeText(e){return Vs(this._home(),e,{hass:this.hass,t:(e,t)=>this._t(e,t),format:e=>this._formatValue(e),name:e=>this._name(e),hasMeter:"electricity"===this._tab&&this.draftSources.some(e=>"home"===e.type),tops:this._coverage?()=>this._tops():null})}_coverageRatio(){const e=this._home();return null==e?.value||e.stale?null:tt(e.value,this._tops())}_energyLoading(){return"now"!==this._period&&null===this._energy}_tops(){const e=this.draft,t=this._values(e);return we(e).map(e=>t.get(e.stat)??null)}_blockStyle(e){return`left:${e.x}px;top:${e.y}px;width:${e.w}px;height:${e.h}px`}_renderBlock(e,t,s,r,n){const i=this._blockStyle(e);switch(e.kind){case"group":return this._renderGroupBlock(e,n.get(e.id)??null);case"home":{const e=this._dragHandlers(Nr),t=this._restMenu(us);return B`<div
          class="block home ${this._dropClass(Nr)} ${t?"has-menu":""}"
          style=${i}
          role=${t?"button":U}
          tabindex=${t?"0":U}
          aria-haspopup=${t?"dialog":U}
          @dragover=${e.over}
          @dragleave=${e.leave}
          @drop=${e.drop}
          @click=${t?.click??U}
          @keydown=${t?.keydown??U}
        >
          ${Vt("home")}
          <div class="block-text">
            <span class="node-name">${this._t("home")}</span>
            ${this._homeText(s)}
          </div>
          ${this._issuesFor(us).length?B`<span class="badge" title=${this._issuesFor(us).map(e=>this._issueText(e)).join("\n")}
                >!</span
              >`:U}
          ${this._renderHintMark(this._hintsFor(us))}
        </div>`}case"source":case"placeholder":{const t=e.role??"import",s=this._roleLabel("consumption"===t?e.source?.type??"gas":t),r=rn(t),n=r?`${tn}${r}:${e.id}`:null,o=e.stat?[e.stat]:"placeholder"===e.kind&&"import"===t?this._powerOnlyGridStats():[],a=n?this._dragHandlers(n):null;return B`<button
          class="block source ${e.kind} ${n?this._dropClass(n):""}"
          style="${i};--source-color:${cs[t]??"var(--divider-color)"}"
          title=${this._t("sources_hint")}
          data-role=${t}
          @dragover=${a?.over}
          @dragleave=${a?.leave}
          @drop=${a?.drop}
          @click=${()=>{"placeholder"===e.kind&&r?this._dialog={kind:"assign",role:r}:this._dialog={kind:"source",role:t,label:s,stat:e.stat??null}}}
        >
          <div class="block-text">
            <span class="node-name">${"placeholder"===e.kind?`+ ${s}`:s}</span>
            ${e.stat?this._renderSourceSub(e):U}
          </div>
          ${o.some(e=>this._haIssuesFor(e).length)?B`<span class="badge" title=${o.map(e=>this._badgeTitle(e,[])).filter(Boolean).join("\n")}
                >!</span
              >`:U}
          ${"source"===e.kind&&e.stat?this._renderHintMark(this._hintsFor(e.stat,t)):U}
        </button>`}case"solar":return this._renderSolarBlock(e);case"untracked":{const s=this._untrackedText(e.stat,r.get(e.stat),t),n=this._restMenu(e.stat);return B`<div
          class="block untracked ${n?"has-menu":""}"
          style=${i}
          data-parent=${e.stat}
          role=${n?"button":U}
          tabindex=${n?"0":U}
          aria-haspopup=${n?"dialog":U}
          @click=${n?.click??U}
          @keydown=${n?.keydown??U}
        >
          <div class="block-text">
            <span class="node-name">${this._t("untracked")}</span>
            <span class="sub" title=${s.title??U}>${s.text}</span>
          </div>
        </div>`}default:return this._renderDeviceBlock(e,t)}}_restMenu(e){if("electricity"!==this._tab)return null;const t=()=>{this._dialog={kind:"untracked",parent:e}};return{click:t,keydown:e=>{"Enter"!==e.key&&" "!==e.key||(e.preventDefault(),t())}}}_renderSolarBlock(e){const t=e.stat,s=e.placedAt,r=this._sourceValueText(e);return B`<div
      class="block solar placed ${"solar"===this._dragged?.kind&&this._dragged.stat===t?"dragged":""}"
      style="${this._blockStyle(e)};--source-color:${cs.production}"
      draggable="true"
      data-solar=${t}
      data-at=${s}
      title=${this._t("solar_block_placed_title")}
      @dragstart=${e=>this._startDrag(e,{kind:"solar",stat:t})}
      @dragend=${this._endDrag}
      @click=${()=>this._dialog={kind:"solar_place",solar:t,stat:s}}
    >
      ${Vt("sun")}
      <div class="block-text">
        <span class="node-name">${this._solarName(t)}</span>
        ${null===r?U:B`<span class="sub">${r}</span>`}
      </div>
    </div>`}_renderSourceSub(e){const t=e.source?.name||this._name(e.stat),s="source"===e.kind?this._sourceValueText(e):null;return B`<span class="sub"
      >${null===s?U:B`<span class="value">${s}</span> · `}${t}</span
    >`}_sourceValueText(e){const t=e.role??"import";if(!e.stat||"consumption"===t)return null;if("gas"===t)return this._gasValueText(e.stat);if("now"!==this._period&&this._home()?.stale===e.stat)return null;const s="now"===this._period?this.hass?Ne(this.hass,e.source,t):null:this._energy?.energy[e.stat]??null;return null===s?null:this._formatValue(s,e.stat)}_gasValueText(e){if("now"===this._period){const t=this.draftSources.find(t=>"gas"===t.type&&t.stat_energy_from===e)?.stat_rate;if(this._hasDevices()&&"string"==typeof t&&this.hass){const e=Te(this.hass,t,"gas");return null===e?null:Rs(this.hass,e,this._gasUnit())}const s="string"==typeof t?this.hass?.states[t]:void 0,r=s?Number(s.state):NaN;return s&&""!==s.state&&Number.isFinite(r)?`${Ls(this.hass,r,2)} ${s.attributes.unit_of_measurement??""}`.trim():null}const t=this._energy?.energy[e];if(null==t)return null;const s=this._info(e)?.unit;return Is(this.hass,t,js(s),this._gasUnit())}_renderDeviceBlock(e,t){const s=e.stat,r=e.node,n=this._name(s,t),i=this._issuesFor(s),o=i.length>0||this._haIssuesFor(s).length>0,a=this._suggestionFor(s),l=i.some(e=>"error"===e.severity)||null!==r.problem,u=this._dragHandlers(s),c=t.find(e=>e.stat_consumption===s),d=c?this._values([c]).get(s)??null:null,_=this._info(s),h=this._restMissing(s,d,t),p=[null===d?null:this._formatValue(d,s),h?.text,_?.area_name].filter(Boolean).join(" · "),m=this._collapsed.has(s),g=this._isRest(s);return B`<div
      class="block device node ${g?"rest":""} ${a?"suggested":""} ${this._findClass(s)} ${this._selected===s?"selected":""} ${this._multi.has(s)?"multi":""} ${this._dropTarget===s?"drop":""} ${l?"has-error":o?"has-warning":""} ${"solar"!==this._dragged?.kind&&this._dragged?.stat===s?"dragged":this._dragged&&this._canDrop(s)?"can-drop":""}"
      style=${this._blockStyle(e)}
      draggable=${g?"false":"true"}
      data-stat=${s}
      @dragstart=${e=>g?e.preventDefault():this._startDrag(e,{kind:"device",stat:s})}
      @dragend=${this._endDrag}
      @dragover=${u.over}
      @dragleave=${u.leave}
      @drop=${u.drop}
      @click=${e=>{this._selecting(e)?this._toggleMulti(s):(this._selected=s,this.narrow&&(this._dialog={kind:"details"}))}}
    >
      ${r.children.length?B`<button
            class="icon toggle"
            aria-label=${n}
            aria-expanded=${String(!m)}
            @click=${e=>{e.stopPropagation(),this._toggle(s)}}
          >
            ${m?"▸":"▾"}
          </button>`:U}
      <div class="block-text">
        <span class="node-name" title=${n}>${n}</span>
        ${p?B`<span class="sub" title=${h?.title??U}>${p}</span>`:U}
      </div>
      ${o||r.problem?B`<span class="badge" title=${this._badgeTitle(s,i)}>!</span>`:U}
      ${this._renderHintMark(this._hintsFor(s))}
      ${g?B`<span class="type-mark rest-mark" title=${this._restMarkText(s,t)}>${O`<svg class="type-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d=${"M12 3.5a8.5 8.5 0 1 0 8.5 8.5H12ZM15 3.9A8.5 8.5 0 0 1 20.1 9H15Z"}></path></svg>`}</span>`:this._typeMarks&&this._info(s)?.stat_type?B`<span class="type-mark" title=${this._typeText(s)??U}>${f=this._info(s).stat_type,O`<svg class="type-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d=${Wt[f]}></path></svg>`}</span>`:U}
      ${a?B`<span class="suggestion" title=${this._t("suggestion_text",{parent:this._name(a.parent,t)})}
            >${Vt("lightbulb")}</span
          >`:U}
      <button
        class="icon"
        aria-label=${this._t("actions",{name:n})}
        @click=${e=>{e.stopPropagation(),this._dialog={kind:"actions",stat:s}}}
      >
        ${Vt("dots")}
      </button>
    </div>`;var f}_restMarkText(e,t){const s=t.find(t=>t.stat_consumption===e);return this._t("rest_mark",{parent:this._restParentName(s?at(s):us)})}_renderSolarWhere(e){const t=this._placed[e],s=this.draftOf("electricity").some(e=>e.stat_consumption===t);return t===st||s?B`<p class="solar-where">
        ${Vt("sun")}
        ${t===st?this._t("solar_source_at_home"):this._t("solar_source_in",{device:this._name(t)})}
      </p>
      <button
        class="solar-unplace"
        @click=${()=>{this._close(),this._placeSolar(e,null)}}
      >
        ${this._t("solar_place_remove")}
      </button>`:U}_devicesText(e){return this._countText(At(this._groups,e).length)}_countText(e){return function(e,t,s){return 1===e?t("group_devices_one"):t("group_devices_other",{count:Ls(s,e)})}(e,(e,t)=>this._t(e,t),this.hass)}_renderGroupBlock(e,t){const s=e.group,r=e.id,n=this._collapsed.has(r),i=null===t?null:this._formatValue(t,void 0,At(this._groups,s.id)),o=this._dragHandlers(r);return B`<div
      class="block group ${n?"collapsed":"header"} ${this._multi.has(r)?"multi":""} ${this._dropTarget===r?"drop":""} ${this._dragged?.stat===r?"dragged":this._dragged&&this._canDrop(r)?"can-drop":""}"
      style=${this._blockStyle(e)}
      draggable="true"
      data-group=${s.id}
      @dragstart=${e=>this._startDrag(e,{kind:"group",stat:r})}
      @dragend=${this._endDrag}
      @dragover=${o.over}
      @dragleave=${o.leave}
      @drop=${o.drop}
      @click=${e=>{this._selecting(e)?this._toggleMulti(r):this._toggle(r)}}
    >
      <button
        class="icon toggle"
        aria-label=${s.name}
        aria-expanded=${String(!n)}
        @click=${e=>{e.stopPropagation(),this._toggle(r)}}
      >
        ${n?"▸":"▾"}
      </button>
      <div class="block-text">
        ${n?B`<span class="node-name" title=${s.name}>${s.name}</span>
              <span class="sub">${[this._devicesText(s.id),i].filter(Boolean).join(" · ")}</span>`:B`<span class="node-name" title=${s.name}>${[s.name,i].filter(Boolean).join(" · ")}</span>
              <span class="sub">${this._devicesText(s.id)}</span>`}
      </div>
      <button
        class="icon"
        aria-label=${this._t("group_actions",{name:s.name})}
        @click=${e=>{e.stopPropagation(),this._dialog={kind:"group",id:s.id}}}
      >
        ${Vt("dots")}
      </button>
    </div>`}_renderFrame(e){const t=this._dragHandlers(e.id);return B`<div
      class="frame ${this._dropClass(e.id)}"
      style=${this._blockStyle(e)}
      data-group=${e.group.id}
      @dragover=${t.over}
      @dragleave=${t.leave}
      @drop=${t.drop}
    ></div>`}_toggle(e){const t=new Set(this._collapsed);t.has(e)?t.delete(e):t.add(e),this._collapsed=t}_selecting(e){return this._selectMode||e.ctrlKey||e.metaKey}setSelectMode(e){this._selectMode=e,e||(this._multi=new Set)}_toggleMulti(e){if(this._isRest(e))return;const t=new Set(this._multi);t.has(e)?t.delete(e):t.add(e),this._multi=t}_selectionParent(){const[e]=this._multi;return e?.startsWith(kt)?this._groups.find(t=>$t(t.id)===e)?.parent??null:this.draft.find(t=>t.stat_consumption===e)?.included_in_stat??null}_groupSelection(e){const t=[...this._multi],s=this._groups;if(!Zt(this.draft,s,t))return;const r=t.filter(e=>!e.startsWith(kt)),n=t.filter(e=>e.startsWith(kt)).map(e=>e.slice(6)),i=new Set([...r.map(e=>s.find(t=>t.members.includes(e))?.id??null),...n.map(e=>s.find(t=>t.id===e)?.group??null)]),o={type:"create_group",id:xt(),name:e.trim(),parent:this._selectionParent(),group:1===i.size?[...i][0]:null,members:r,groups:n,...this._kind()};this._close(),this._multi=new Set,this._change(o)}_renderFreeStrip(){return B`<button
      class="free-strip"
      aria-expanded="false"
      title=${this._t("free_expand")}
      @click=${()=>this.setFreeCollapsed(!1)}
    >
      ${Vt("chevronRight")}
      <span class="free-strip-label">${this._t("free_sensors")}</span>
      <span class="free-strip-count"
        >${Ls(this.hass,this._freeCandidates().filter(e=>null===this._holderOf()(e)).length)}</span
      >
      ${this._freeSolarStats().length?B`<span class="free-strip-solar" title=${this._t("solar_block_strip")}>${Vt("sun")}</span>`:U}
    </button>`}_renderCandidates(e=!1){const t=this._freeCandidates(),s=this._holderOf(),r=t.filter(e=>null===s(e)),n=t.filter(e=>null!==s(e));return B`
      <section class="card">
        <div class="card-header">
          <h2>${this._t("free_sensors")}</h2>
          ${e?B`<button
                class="icon fold"
                aria-label=${this._t("free_collapse")}
                title=${this._t("free_collapse")}
                aria-expanded="true"
                @click=${()=>this.setFreeCollapsed(!0)}
              >
                ${Vt("chevronLeft")}
              </button>`:U}
        </div>
        <p class="hint">${this._t(this._tabKey("free_sensors_hint"))}</p>
        ${this._renderFreeSolars()}
        <input
          type="search"
          placeholder=${this._t("search")}
          aria-label=${this._t("search")}
          .value=${this._search}
          @input=${e=>this._search=e.target.value}
        />
        ${0===t.length?B`<p class="empty">${this._t(this._tabKey("no_candidates"))}</p>`:B`<ul class="candidates">
              ${r.map(e=>this._renderCandidate(e))}
            </ul>`}
        ${n.length?B`<details class="contained">
              <summary>
                ${this._t("free_contained")} <span class="contained-count">${Ls(this.hass,n.length)}</span>
              </summary>
              <p class="hint">${this._t("free_contained_hint")}</p>
              <ul class="candidates contained-list">
                ${n.map(e=>this._renderCandidate(e,this._t("free_contained_in",{meter:this._name(s(e))})))}
              </ul>
            </details>`:U}
        ${this._renderPowerSensors()}
      </section>
    `}_renderFreeSolars(){if("electricity"===this._tab&&!this._hasSolar())return B`<details class="solar-howto">
        <summary>${Vt("sun")} ${this._t("solar_howto_title")}</summary>
        <p class="hint">${this._t("solar_howto_text")}</p>
        <button @click=${()=>this._dialog={kind:"assign",role:"production"}}>
          ${this._t("solar_howto_button")}
        </button>
      </details>`;const e=this._freeSolarStats();return e.length?B`<ul class="candidates solar-free">
      ${e.map(e=>B`<li
          class="candidate solar-block"
          draggable="true"
          data-solar=${e}
          @dragstart=${t=>this._startDrag(t,{kind:"solar",stat:e,free:!0})}
          @dragend=${this._endDrag}
        >
          ${Vt("sun")}
          <div class="candidate-text">
            <span class="node-name">${this._t("solar_block_free",{solar:this._solarName(e)})}</span>
            <span class="sub">${this._t("solar_block_free_hint")}</span>
          </div>
          <button class="solar-pick" @click=${()=>this._dialog={kind:"solar_pick",solar:e}}>
            ${this._t("solar_block_pick")}
          </button>
        </li>`)}
    </ul>`:U}_holderOf(){const e=this._usedInDraft();return t=>t.contained_in&&e.has(t.contained_in)?t.contained_in:null}_heldLast(e,t=null){const s=this._holderOf(),r=e=>null!==s(e)&&s(e)!==t;return[...e.filter(e=>!r(e)),...e.filter(r)]}_heldText(e,t=null){const s=this._holderOf()(e);return null===s||s===t?null:this._t("free_contained_in",{meter:this._name(s)})}_renderCandidate(e,t){return B`<li
      class="candidate"
      draggable="true"
      data-stat=${e.stat}
      @dragstart=${t=>this._startDrag(t,{kind:"candidate",stat:e.stat})}
      @dragend=${this._endDrag}
    >
      <div class="candidate-text">
        <span class="node-name">${e.name||e.stat}</span>
        <span class="sub"
          >${t??([e.external?this._t("external_statistic"):null,e.area_name,e.device_name,e.created_helper?this._t("created_by"):null].filter(Boolean).join(" · ")||e.stat)}</span
        >
      </div>
      <button
        @click=${()=>this._hasDevices()?this._dialog={kind:"add",stat:e.stat}:this._assign("gas",e.stat)}
      >
        ${this._t("add")}
      </button>
    </li>`}_renderPowerSensors(){const e=this._freePowerSensors();if(0===e.length)return U;const t=this._deviceKind(),s="water"===t?"flow_only_hint":"gas"===t?"flow_only_hint_gas":"power_only_hint";return B`<h3>${this._t("electricity"===t?"power_only":"flow_only")}</h3>
      <p class="hint">${this._t(s)}</p>
      <ul class="candidates power-only">
        ${e.map(e=>B`<li data-stat=${e.stat}>
            <div class="candidate-text">
              <span class="node-name">${e.name||e.stat}</span>
              <span class="sub">${[e.area_name,e.device_name].filter(Boolean).join(" · ")||e.stat}</span>
            </div>
            <button @click=${()=>this._dialog={kind:"integral",stat:e.stat}}>
              ${this._t("create_meter")}
            </button>
          </li>`)}
      </ul>`}_renderDetails(){const e=this._selected,t=this.draft,s=t.find(t=>t.stat_consumption===e);if(!e||!s)return B`<section class="card">
        <div class="card-header"><h2>${this._t("details")}</h2></div>
        <p class="empty">${this._t("select_hint")}</p>
      </section>`;const r=this._info(e),n=this._deviceKind(),i="electricity"!==n,o=this.hass?Te(this.hass,s.stat_rate,n):null,a=null===o?null:"water"===n?Ns(this.hass,o,this._waterUnit()):"gas"===n?Rs(this.hass,o,this._gasUnit()):Ds(this.hass,o),l="water"===n?"detail_volume":"gas"===n?"detail_volume_gas":"detail_energy",u=we(t),c=this._values(t),d=this._gasMixed(u).has(e)?null:Pe(u,c).get(e),_="now"===this._period?void 0:c.get(e)??null,h=this._issuesFor(e),p=(e,t)=>B`<dt>${this._t(e)}</dt>
        <dd>${t||this._t("none")}</dd>`;return B`
      <section class="card">
        <div class="card-header"><h2>${this._name(e,t)}</h2></div>
        <dl>
          ${p("detail_statistic",e)}
          ${p(i?"detail_flow_sensor":"detail_power_sensor",s.stat_rate)}
          ${p("detail_device",r?.device_name)} ${p("detail_area",r?.area_name)}
          ${p(i?"detail_flow":"detail_power",a)}
          ${void 0!==_?p(l,null===_?null:this._formatValue(_,e)):U}
          ${p("detail_type",r?.stat_type?this._typeText(e):this._t("type_sensor"))}
          ${r?.created_helper?p("detail_helper",this._t("created_by")):U}
          ${void 0!==d?p("detail_untracked",null===d?null:this._untrackedText(e,d,t).text):U}
        </dl>
        ${h.length?B`<h3>${this._t("detail_issues")}</h3>
              <ul class="issues">
                ${h.map(t=>B`<li class=${t.severity}>
                    ${this._issueText(t)}
                    ${"children_exceed_parent"===t.code&&this._offersSolarSetup(e)&&!this._hintsFor(e).some(e=>"solar_above"===e.code)?B`<p class="hint children-solar">${this._t("hint_children_solar")}</p>
                          <button class="link" @click=${()=>this._openSolarSetup(e)}>
                            ${this._t("solar_setup")}
                          </button>`:U}
                  </li>`)}
              </ul>`:U}
        ${this._renderHaIssues(e)} ${this._renderHints(e)} ${this._renderSuggestion(e,t)}
      </section>
    `}_renderSelection(){const e=this._multi.size;if(0===e&&!this._selectMode)return U;const t=this._selectMode?B`<button class="select-done" @click=${()=>this.setSelectMode(!1)}>${this._t("select_done")}</button>`:U;if(0===e)return B`<div class="selection">
        <span>${this._t("selected_count",{count:Ls(this.hass,0)})}</span>
        ${t}
      </div>`;const s=Zt(this.draft,this._groups,[...this._multi]);return B`<div class="selection">
      <span>${this._t("selected_count",{count:Ls(this.hass,e)})}</span>
      <button
        class="group-selection"
        ?disabled=${!s}
        title=${s?"":this._t("group_parents_hint")}
        @click=${()=>{this._renameValue="",this._dialog={kind:"group_name"}}}
      >
        ${this._t("group_selection")}
      </button>
      <button class="clear-selection" @click=${()=>this._multi=new Set}>${this._t("clear_selection")}</button>
      ${t}
      ${s?U:B`<span class="group-hint">${this._t("group_parents_hint")}</span>`}
    </div>`}_renderFooter(){return 0!==this._changes.length||0!==this._multi.size||this._selectMode?B`<div class="footer">${this._renderSelection()} ${this._changes.length?this._renderDraftBar():U}</div>`:U}_renderDraftBar(){const e=this._changeCount(),t=this._validation?.issues.filter(e=>"error"===e.severity&&!e.existing).length??0;return B`
      <span class="count"
        >${1===e?this._t("change_one"):this._t("change_other",{count:Ls(this.hass,e)})}</span
      >
      ${t?B`<span class="blocked" title=${this._t("blocked_hint")}
            >${Vt("alert")}
            ${1===t?this._t("blocked_one"):this._t("blocked_other",{count:Ls(this.hass,t)})}</span
          >`:U}
      <button
        class="undo-change"
        title=${this._t("undo_change_hint")}
        aria-label=${this._t("undo_change")}
        @click=${()=>this._undoChange()}
      >
        ${Vt("undo")} <span class="label">${this._t("undo_change")}</span>
      </button>
      <button class="discard" @click=${()=>this._askDiscard()}>${this._t("discard")}</button>
      <button class="primary" @click=${()=>this._openConfirm()}>${this._t("save")}</button>
    `}_renderHintMark(e){return e.length?B`<span class="hint-mark" title=${e.map(e=>this._hintText(e)).join("\n")}>i</span>`:U}_hintAction(e){switch(e.code){case"returned_energy":return this._offersSolarSetup(e.stat)?B`<button class="primary" @click=${()=>this._openSolarSetup(e.stat)}>${this._t("solar_setup")}</button>`:U;case"solar_above":return this._offersSolarSetup(e.stat)?B`<button
              class="primary"
              @click=${()=>this._openSolarSetup(e.stat,String(e.data?.solar))}
            >
              ${this._t("hint_solar_above_setup")}
            </button>`:U;case"solar_elsewhere":return B`<button class="primary" @click=${()=>this._dialog={kind:"replace",stat:e.stat}}>
          ${this._t("replace_with")}
        </button>`;case"rest_removed_outside":return B`<button
          class="primary"
          ?disabled=${this._busy}
          @click=${()=>{this._deleteRestHelpers(String(e.data.rest))}}
        >
          ${this._t("rest_delete_helpers")}
        </button>`;case"rest_power_unused":return B`<button
          class="primary"
          ?disabled=${this._busy}
          @click=${()=>{this._deleteRestHelpers(e.stat,!0)}}
        >
          ${this._t("rest_delete_power_helper")}
        </button>`;case"rest_sync_failed":return B`<button class="primary" ?disabled=${this._busy} @click=${()=>{this._retryRestSync()}}>
          ${this._t("rest_retry")}
        </button>`;case"daily_in_sum":return B`<button class="primary" @click=${()=>this._openEntitySettings(e.stat)}>
          ${this._t("hint_open_helper")}
        </button>`;case"power_available":{const t=br(e),s=null===t?{kind:"device",stat:e.stat}:{kind:"source",stat:e.stat,role:t};return B`<button class="primary" @click=${()=>this._openPowerDialog(s,this._hintPreselect(e))}>
          ${this._t("electricity"===e.kind?"hint_set_power":"hint_set_flow")}
        </button>`}case"gross_off":return Sr(e)?B`<button class="primary" @click=${()=>this._openPowerDialog({kind:"device",stat:e.stat})}>
              ${this._t("power_sensor")}
            </button>`:U;case"gross_unknown":{const t=e.data?.input;return"string"==typeof t?B`<button class="primary" @click=${()=>this._openMoreInfo(t)}>${this._t("hint_show_sensor")}</button>`:U}case"solar_term_short":case"solar_term_high":{const t=this._hintPower(e);return null!==t?B`<button class="primary" @click=${()=>this._openMoreInfo(t)}>${this._t("hint_show_sensor")}</button>`:U}default:return U}}_hintPreselect(e){const t=br(e);if(null===t||!Yr.has(t))return"string"==typeof e.data?.entity_id?e.data.entity_id:void 0}_renderHints(e,t){const s=this._hintsFor(e,t);return s.length?B`<h3>${this._t("hints")}</h3>
      ${s.map(e=>B`<div class="hint-line" data-code=${e.code}>
          <p>
            <span class="hint-mark">i</span> ${this._hintText(e)}
            ${this._hintReadme(e)?B`<a class="readme" href=${this._hintReadme(e)} target="_blank" rel="noreferrer"
                  >${this._t("hint_readme")}</a
                >`:U}
          </p>
          <div class="dialog-actions">
            ${this._hintAction(e)}
            ${xr(e)?B`<button
                  title=${this._t(function(e){return void 0!==hr[e.code]}(e)?"hint_dismiss_event_title":"hint_dismiss_title")}
                  @click=${()=>{this._dismissHint(e)}}
                >
                  ${this._t("hint_dismiss")}
                </button>`:U}
          </div>
        </div>`)}`:U}_renderSuggestion(e,t){const s=this._suggestionFor(e);return s?B`<div class="suggestion-line">
      <p>${Vt("lightbulb")} ${this._t("suggestion_text",{parent:this._name(s.parent,t)})}</p>
      <div class="dialog-actions">
        <button class="primary" @click=${()=>this._applySuggestion(s)}>${this._t("suggestion_apply")}</button>
        <button @click=${()=>{this._ignoreSuggestion(s)}}>${this._t("suggestion_ignore")}</button>
      </div>
    </div>`:U}_renderHaIssues(e){const t=this._haIssuesFor(e);return t.length?B`<h3>${this._t("ha_reports")}</h3>
          <ul class="issues ha-issues">
            ${t.map(t=>B`<li class="warning">${Os(this.hass,t,e)}</li>`)}
          </ul>`:U}_issueText(e){if("counted_twice"===e.code&&"string"==typeof e.details.meter)return this._t("issue_counted_twice_in",{meter:this._name(e.details.meter)});const t=`issue_${e.code}`;return Ms(t)?this._t(t,{unit:String(e.details.unit??"")}):e.code}_diffText(e){const t=this._diffLine(e);return"water"===e.kind?this._t("diff_water",{text:t}):"gas"===e.kind?this._t("diff_gas",{text:t}):t}_groupDiffLine(e){const t=e.name??"",s=this._countText(e.count??0);switch(e.type){case"group_created":return this._t("diff_group_created",{name:t,devices:s});case"group_renamed":return this._t("diff_group_renamed",{from:e.from??"",to:e.to??""});case"group_dissolved":return this._t("diff_group_dissolved",{name:t});default:return this._t("diff_group_changed",{name:t,devices:s})}}_diffLine(e){if(e.type.startsWith("group_"))return this._groupDiffLine(e);const t=e.kind??"electricity",s=this.draftOf(t),r=this._snapshot?.prefs,n=("water"===t?r?.device_consumption_water:"gas"===t?r?.device_consumption_gas:r?.device_consumption)??[],i=this._name(e.stat,e.kind?s:void 0),o=e.to?this._name(e.to,s):"";switch(e.type){case"added":return e.parent?this._t("diff_added_under",{name:i,to:this._name(e.parent,s)}):this._t("diff_added",{name:i});case"removed":return this._t("diff_removed",{name:this._name(e.stat,n)});case"moved":return e.to?this._t("diff_moved",{name:i,to:o}):this._t("diff_moved_top",{name:i});case"renamed":{const t=e.from||this._name(e.stat,n);return e.to?this._t("diff_renamed",{name:t,to:e.to}):this._t("diff_renamed_reset",{name:t})}case"source_added":case"source_removed":return this._t("source_added"===e.type?"diff_source_added":"diff_source_removed",{name:i,role:this._roleLabel(e.role)});case"source_rate":return this._t("water"===e.role||"gas"===e.role?"diff_source_rate_flow":"diff_source_rate",{name:i,role:this._roleLabel(e.role)});default:return this._t("electricity"===t?"diff_rate":"diff_rate_water",{name:i})}}_roleLabel(e){const t=`role_${e??""}`;return Ms(t)?this._t(t):e??""}_sensorList(e,t){const s=this._heldLast(this._freeCandidates("").filter(t=>!e.includes(t.stat)));return 0===s.length?B`<p class="empty">${this._t("no_candidates")}</p>`:B`<ul class="targets">
      ${s.map(e=>{const s=this._heldText(e);return B`<li>
          <button class="target" data-target=${e.stat} @click=${()=>t(e.stat)}>
            ${s?B`<span class="candidate-text">
                  <span class="node-name">${e.name||e.stat}</span>
                  <span class="sub">${s}</span>
                </span>`:e.name||e.stat}
          </button>
        </li>`})}
    </ul>`}_renderCheck(e){const t=e.issues.filter(e=>"error"===e.severity&&!e.existing),s=e.issues.filter(e=>"error"===e.severity&&e.existing),r=e.issues.filter(e=>"warning"===e.severity),n=e=>B`<ul class="issues">
        ${e.map(e=>B`<li class=${e.severity}>
              ${this._name(e.stat)}: ${this._issueText(e)}
              <button class="link" @click=${()=>this._showIssue(e)}>${this._t("show_block")}</button>
            </li>`)}
      </ul>`;return B`<ul class="diff">
        ${e.diff.map(e=>B`<li>${this._diffText(e)}</li>`)}
      </ul>
      ${t.length?B`<p>${this._t("confirm_errors")}</p>${n(t)}`:U}
      ${s.length?B`<p class="kept-note">
              ${Vt("alert")} ${this._t(e.rejected?"confirm_kept_rejected":"confirm_kept")}
            </p>
            ${n(s)}`:U}
      ${r.length?B`<p>${this._t("confirm_warnings")}</p>${n(r)}`:U}
      ${e.rejected?B`<p>${this._t("confirm_rejected")}</p>
            <p class="rejected">${e.rejected}</p>`:U}`}_tabKey(e){return"free_sensors_hint"!==e||this._hasDevices()?"electricity"===this._tab?e:`${e}_${this._tab}`:"free_sensors_hint_gas_sources"}_diagramTitle(){return"electricity"===this._tab?"diagram":"gas"===this._tab&&this._hasDevices()?"diagram_gas_flow":`diagram_${this._tab}`}_showIssue(e){this._close(),this.setTab(e.kind??"electricity"),this._reveal(e.stat)}_summaryText(e){return Object.entries(e).map(([e,t])=>{const s=`summary_${e}`;return Ms(s)?this._t(s,{count:String(t)}):`${e}: ${t}`}).join(", ")}_renderDialog(){return B`<dialog
      @close=${e=>{e.target.open||(this._dialog=null)}}
      @cancel=${e=>{if("power"===this._dialog?.kind&&this._dialog.back)return e.preventDefault(),void(this._dialog=this._dialog.back);this._dialog=null}}
    >
      ${this._dialog?this._renderDialogContent(this._dialog):U}
      ${this._dialog&&this._toast?this._renderToast():U}
    </dialog>`}_closeButton(e="cancel",t=""){return B`<button class=${t||U} @click=${()=>this._close()}>${this._t(e)}</button>`}_nameField(e=""){return B`<label
      >${this._t("name_label")}
      <input
        type="text"
        .value=${this._renameValue}
        placeholder=${e||U}
        @input=${e=>this._renameValue=e.target.value}
      />
    </label>`}_nameTakenWarning(e){return B`<p class="warning">${this._t("error_group_name_taken",{stat:e})}</p>`}_close(){this._resetSumCheck(),this._dialog=null}_targetList(e,t){return 0===e.length?B`<p class="empty">${this._t("no_targets")}</p>`:B`<ul class="targets">
      ${e.map(e=>B`<li>
          <button class="target" data-target=${e??Nr} @click=${()=>t(e)}>
            ${null===e?this._t("top_level"):this._name(e)}
          </button>
        </li>`)}
    </ul>`}_renderSum(e){const t=this._sumContext(),{fixed:s,all:r}=tr(t,e),n=new Map(r.map(e=>[e,rr(t,e)])),i=[...n.values()].some(e=>null!==e),o=e.grossOk??[],a=ar(t,r),l=lr(t,r,a),u=ur(t,r,o),c=!i&&null===u&&(d=t,_=r,new Set(_.map(e=>String(d.hass?.states[e]?.attributes.state_class)))).size>1;var d,_;const h=this._renameValue.trim(),{rates:p,missing:m,blockedBySource:g}=nr(t,r),f=null===u?ir(t,r):null,v=this._sumCheck,b=null===u,w=b&&r.some(e=>!(e in v.evidence)&&!v.failed.includes(e)),y=b&&r.some(e=>v.failed.includes(e)),k=b?cr(t,v,r):[],$=b?function(e,t,s){return s.filter(s=>null===t.evidence[s]?.periodic&&!0!==e.info(s)?.daily_reset)}(t,v,r):[],x=this._deviceKind(),S="electricity"!==x,z=(t,s)=>this._setSum({...e,added:t,picking:s}),E=e.picking?dr(t,e):[],A=this._busy?null:h?0===r.length?this._t("sum_need_member"):!w||i||c?null:this._t("sum_checking"):this._t("sum_need_name"),C=!h||0===r.length||i||c||null!==u||a.length>0||w||k.length>0||this._busy;return B`<h2>${this._t("sum_create")}</h2>
      <label
        >${this._t("name_label")}
        <input
          type="text"
          .value=${this._renameValue}
          @input=${e=>{this._renameValue=e.target.value,"sum"!==this._dialog?.kind||this._dialog.named||(this._dialog={...this._dialog,named:!0})}}
        />
      </label>
      ${this._entityNamed(h)?B`<p class="hint warning sum-name-exists">${this._t("sum_name_exists",{name:h})}</p>`:U}
      <h3>${this._t("sum_members")}</h3>
      ${null!==e.group?B`<p class="hint">${this._t("sum_fixed_hint")}</p>`:U}
      <ul class="sum-members">
        ${r.map(t=>{const r=n.get(t)??null,i=this._name(t);return B`<li class="sum-member" data-stat=${t}>
            <div class="candidate-text">
              <span class="node-name">${i}</span>
              ${r?B`<span class="sub warning">${r}</span>`:U}
              ${$.includes(t)?B`<span class="sub warning sum-member-unchecked">${this._t("sum_member_unchecked")}</span>`:U}
              ${l.includes(t)?B`<label class="check sum-gross-ok">
                    <input
                      type="checkbox"
                      .checked=${o.includes(t)}
                      @change=${s=>this._setSum({...e,grossOk:s.target.checked?[...o,t]:o.filter(e=>e!==t)})}
                    />
                    ${this._t("sum_gross_ok",{name:i})}
                  </label>`:U}
            </div>
            ${s.includes(t)?U:B`<button
                  class="icon remove"
                  aria-label=${this._t("sum_remove",{name:i})}
                  title=${this._t("sum_remove",{name:i})}
                  @click=${()=>z(e.added.filter(e=>e!==t),e.picking)}
                >
                  ✕
                </button>`}
          </li>`})}
      </ul>
      ${i?B`<p class="warning">${this._t("sum_blocked")}</p>`:U}
      ${a.length?B`<p class="warning sum-solar-save-first">
            ${this._t("sum_solar_save_first",{names:a.map(e=>this._name(e)).join(", ")})}
          </p>`:U}
      ${null!==u?this._renderSumSolar(u,s):U}
      ${c?this._renderSumMixed(r):U}
      ${k.length?B`<div class="warning sum-periodic">
            <p>${this._t("sum_periodic")}</p>
            <ul>
              ${k.map(({stat:e,evidence:t})=>B`<li>${this._t("sum_periodic_member",{name:this._name(e),evidence:t})}</li>`)}
            </ul>
            <p>${this._t("sum_periodic_way")}</p>
            ${"electricity"===this._tab&&this._hasSolar()?B`<p>${this._t("sum_periodic_solar")}</p>`:U}
          </div>`:U}
      ${y?B`<p class="hint warning sum-unchecked">${this._t("sum_check_unknown")}</p>
            <button
              class="sum-recheck"
              ?disabled=${this._busy}
              @click=${()=>this._sumCheck={...this._sumCheck,failed:[]}}
            >
              ${this._t("sum_check_retry")}
            </button>`:U}
      ${e.picking?E.length?B`<ul class="targets">
              ${E.map(t=>B`<li>
                  <button class="target" data-target=${t} @click=${()=>z([...e.added,t],!1)}>
                    ${this._name(t)}
                  </button>
                </li>`)}
            </ul>`:B`<p class="empty">${this._t("sum_no_sensors")}</p>`:B`<button class="sum-add" @click=${()=>z(e.added,!0)}>${this._t("sum_add")}</button>`}
      ${null!==f?B`<label class="check sum-replace">
              <input
                type="checkbox"
                .checked=${!1!==e.replace}
                @change=${t=>this._setSum({...e,replace:t.target.checked})}
              />
              ${this._t("sum_replace",{name:this._name(f)})}
            </label>
            <p class="hint">${this._t("sum_replace_reason")}</p>`:U}
      ${null===u?B`<p class="hint">
              ${null!==f&&!1!==e.replace?this._t("sum_text_replace",{helper:h,name:this._name(f)}):this._t("sum_text",{helper:h})}
            </p>
            ${p.length?B`<p class="hint">
                  ${this._t(S?"sum_rate_hint_water":"sum_rate_hint",{helper:this._sumRateName(h)})}
                </p>`:g?B`<p class="hint sum-rate-none">
                    ${this._t("water"===x?"sum_rate_source_water":"gas"===x?"sum_rate_source_gas":"sum_rate_source_sign")}
                  </p>`:m.length?B`<p class="hint sum-rate-none">
                      ${this._t(S?"sum_rate_missing_water":"sum_rate_missing",{names:m.map(e=>this._name(e)).join(", ")})}
                    </p>`:U}`:U}
      ${e.error?B`<p class="warning sum-error">${e.error}</p>`:U}
      ${A?B`<p class="hint sum-why">${A}</p>`:U}
      <div class="dialog-actions">
        ${this._closeButton()}
        <button class="primary" ?disabled=${C} @click=${()=>this._createSum(e)}>
          ${this._busy?this._t("creating"):this._t("sum_create_button")}
        </button>
      </div>`}_renderRestActions(e,t){const s=this._name(e,t),r=t.find(t=>t.stat_consumption===e),n=void 0!==r&&!r.stat_rate&&null!==ss(this._restPrefs(),at(r),[...this._rests()],e=>this._info(e)).power;return B`<h2>${s}</h2>
      <p class="hint">${this._restMarkText(e,t)}</p>
      <div class="dialog-actions column-actions">
        <button @click=${()=>this._openMoreInfo(e)}>${this._t("hint_show_sensor")}</button>
        ${n?B`<button class="rest-add-power" ?disabled=${this._busy} @click=${()=>this._addRestPower(e)}>
              ${this._t("rest_add_power")}
            </button>`:U}
        <button
          class="danger"
          @click=${()=>{this._close(),this._selected===e&&(this._selected=null),this._change({type:"remove",stat:e,...Ye("electricity")})}}
        >
          ${this._t("remove")}
        </button>
        ${this._closeButton()}
      </div>`}_renderRest(e){const t=this._restPrefs(),s=[...this._rests()],r=e=>this._info(e),n=function(e,t,s){const r=new Set(e.device_consumption.map(e=>e.stat_consumption));return(dt(e,t,s).energy??[]).filter(([e,t])=>t<0&&r.has(e)).map(([e])=>e)}(t,e.parent,s),i=ts(t,e.parent,s),o=this._sumCheck,a=cr(this._sumContext(),o,i),l=a.map(({stat:e})=>e),u=rs(t,e.parent,s,r,l),c=ss(t,e.parent,s,r,l),d=i.some(e=>!(e in o.evidence)&&!o.failed.includes(e)),_=i.some(e=>o.failed.includes(e)),h=n.filter(e=>{const t=this.hass?.states[e]?.state;return void 0!==t&&(""===t.trim()||!Number.isFinite(Number(t)))}),p=this._renameValue.trim(),m=e.parent===us,g=this._restParentName(e.parent),f=this._busy?null:p?d&&null===u?this._t("sum_checking"):null:this._t("sum_need_name"),v=!p||null!==u||d||this._busy;return B`<h2>${this._t("rest_title")}</h2>
      ${this._nameField()}
      ${n.length?B`<p class="hint rest-text">
            ${this._t(m?"rest_text_home":"rest_text",{name:p,parent:g,children:n.map(e=>this._name(e)).join(", ")})}
          </p>`:U}
      ${null===u?B`<p class="hint rest-power">
              ${null!==c.power?this._t("rest_power_yes",{helper:this._restPowerName(p)}):this._t(m?"rest_power_no_home":"rest_power_no",{parent:g})}
            </p>
            <p class="hint">${this._t("rest_follows")}</p>`:B`<div class="warning rest-reason">
            <p>${this._t(Yt[u],{meters:this._meterNames(c.daily??[])})}</p>
            ${a.length?B`<ul>
                  ${a.map(({stat:e,evidence:t})=>B`<li>${this._t("sum_periodic_member",{name:this._name(e),evidence:t})}</li>`)}
                </ul>`:U}
          </div>`}
      ${_&&null===u?B`<p class="hint warning rest-unchecked">${this._t("rest_check_unknown")}</p>`:U}
      ${h.length&&null===u?B`<p class="hint rest-missing">
            ${this._t("rest_missing_now",{names:h.map(e=>this._name(e)).join(", ")})}
          </p>`:U}
      ${e.error?B`<p class="warning rest-error">${e.error}</p>`:U}
      ${f?B`<p class="hint rest-why">${f}</p>`:U}
      <div class="dialog-actions">
        ${this._closeButton()}
        <button class="primary" ?disabled=${v} @click=${()=>this._createRest(e)}>
          ${this._busy?this._t("creating"):this._t("sum_create_button")}
        </button>
      </div>`}_renderSumSolar(e,t=[]){const{solars:s,holders:r,devices:n}=e,i=e=>e.map(e=>this._name(e)).join(", "),o=e=>e.some(e=>t.includes(e)),a=o(s);return B`${s.length?B`<p class="warning sum-solar-is">${this._t("sum_solar_is",{names:i(s)})}</p>`:U}
      <p class="warning sum-solar">${this._t("sum_solar_use_setup")}</p>
      ${r.length?B`<p class="hint sum-solar-holders">
            ${this._t(o(r)?"sum_solar_holders_group":"sum_solar_holders",{names:i(r)})}
          </p>`:U}
      ${0===s.length?U:0===n.length?B`<p class="hint sum-solar-no-device">
              ${this._t(a?"sum_solar_no_device_group":"sum_solar_no_device")}
            </p>`:B`${n.length>1?B`<p class="hint sum-solar-one-device">
                    ${this._t(a?"sum_solar_one_device_group":"sum_solar_one_device")}
                  </p>`:a?B`<p class="hint sum-solar-group-move">${this._t("sum_solar_group_move")}</p>`:U}
              ${n.map(t=>B`<button class="sum-solar-setup" @click=${()=>this._openSolarSetup(t,e.solar)}>
                    ${this._t("sum_solar_open_setup",{name:this._name(t,this.draft)})}
                  </button>`)}`}`}_renderSumMixed(e){const t=e=>String(this.hass?.states[e]?.attributes.state_class),s=e.map(e=>`${this._name(e)}: ${t(e)}`).join(", ");return B`<p class="warning sum-mixed">
        ${this._t("error_sum_state_classes_differ")} ${this._t("sum_state_class_list",{list:s})}
      </p>
      ${e.some(e=>"total"===t(e))?B`<p class="hint sum-mixed-total">${this._t("sum_mixed_total")}</p>`:U}`}_renderSolar(e){const t={stat:e.stat,solar:e.solar??null,...e.resume?{resume:e.resume}:{},deviceName:this._name(e.stat,this.draft),solars:this._setupSolars(),busy:this._busy,name:e=>this._name(e,this.draft),sensorName:e=>this._sensorName(e),draft:()=>this._snapshot&&this._changes.length?{base_hash:this._snapshot.hash,changes:this._changes}:null,reload:()=>this._load(),canPlace:t=>null!==this._solarDrop(t,e.stat),placeHere:!0===e.place,innerPlace:t=>{const s=this._placed[t];return void 0!==s&&!0!==e.place&&ke(this.draft,s).includes(e.stat)?this._name(s,this.draft):null}};return B`${_e(e,B`<efm-solar-setup
        .hass=${this.hass}
        .localize=${this._localize}
        .context=${t}
        @close=${()=>this._close()}
        @place=${e=>{this._close(),this._placeSolar(e.detail.solar,e.detail.stat)}}
        @created=${t=>{this._onSolarCreated(e,t.detail)}}
        @failed=${e=>{this._onSolarFailed(e.detail.error)}}
        @set-solar-power=${t=>this._powerFromSetup(e,{kind:"source",stat:t.detail.solar,role:"production"},t.detail.state)}
        @set-circuit-power=${t=>this._powerFromSetup(e,{kind:"device",stat:t.detail.stat},t.detail.state)}
        @open-settings=${t=>this._settingsFromSetup(e,t.detail.entity_id,t.detail.state)}
      ></efm-solar-setup>`)}`}_powerFromSetup(e,t,s){this._openPowerDialog(t),"power"===this._dialog?.kind&&(this._dialog={...this._dialog,back:{...e,resume:s}})}_settingsFromSetup(e,t,s){this._openEntitySettings(t),this._setupResume={...e,resume:s}}_onHaDialogClosed=e=>{const t=this._setupResume;null!==t&&"ha-more-info-dialog"===e.detail?.dialog&&(this._setupResume=null,null===this._dialog&&(this._dialog=t))};_renderPower(e){const{target:t}=e,s="source"===t.kind?t.role:null,r=this._t("electricity"===this._tab?"power_sensor_label":"flow_sensor_label"),n=null!==s&&Yr.has(s),i="discharge"===s||"charge"===s,o=e=>{"power"===this._dialog?.kind&&(this._dialog={...this._dialog,...e})},a=this._powerChange(e);return B`<h2>${"device"===t.kind?this._name(t.stat,this.draft):this._roleLabel(s)}</h2>
      ${"source"===t.kind?B`<p>${this._name(t.stat)}</p>`:U}
      ${n?B`<div class="power-variants">
            ${Vr.map(t=>B`<label class="check">
                <input
                  type="radio"
                  name="power-variant"
                  value=${t}
                  .checked=${e.variant===t}
                  @change=${()=>o({variant:t})}
                />
                ${this._t(Kr[t])}
              </label>
              <p class="hint power-variant-hint">${this._t(Qr[i?"battery":"grid"][t])}</p>`)}
          </div>`:U}
      ${n&&"two"===e.variant?B`${this._renderPowerPicker(t.stat,e.first,this._roleLabel(i?"discharge":"import"),e=>o({first:e}))}
          ${this._renderPowerPicker(t.stat,e.second,this._roleLabel(i?"charge":"export"),e=>o({second:e}))}`:this._renderPowerPicker(t.stat,e.first,r,e=>o({first:e}))}
      <div class="dialog-actions">
        <button @click=${()=>e.back?this._dialog=e.back:this._close()}>
          ${this._t("cancel")}
        </button>
        <button
          class="primary"
          ?disabled=${null===a}
          @click=${()=>{this._close(),null!==a&&JSON.stringify(a)!==e.initial&&this._change(a),e.back&&(this._dialog=e.back)}}
        >
          ${this._t("ok")}
        </button>
      </div>`}_renderPowerPicker(e,t,s,r){const n=this._powerOptions(e);return t&&!n.some(e=>e.entity_id===t)&&n.unshift({entity_id:t,sameDevice:!1}),B`<label
      >${s}
      <select
        class="power-picker"
        data-value=${t}
        @change=${e=>r(e.target.value)}
      >
        <option value="">${this._t("power_none")}</option>
        ${n.map(e=>B`<option value=${e.entity_id} title=${e.entity_id}>
            ${this._sensorName(e.entity_id)}${e.sameDevice?` · ${this._t("power_same_device")}`:""}
          </option>`)}
      </select>
    </label>`}_renderDialogContent(e){const t=this.draft;switch(e.kind){case"actions":{if(this._isRest(e.stat))return this._renderRestActions(e.stat,t);const s=this._name(e.stat,t);return B`<h2>${s}</h2>
          <div class="dialog-actions column-actions">
            <button @click=${()=>this._dialog={kind:"move",stat:e.stat}}>
              ${this._t("move")}
            </button>
            <button
              @click=${()=>{this._renameValue=t.find(t=>t.stat_consumption===e.stat)?.name??"",this._dialog={kind:"rename",stat:e.stat}}}
            >
              ${this._t("rename")}
            </button>
            <button @click=${()=>this._openPowerDialog({kind:"device",stat:e.stat})}>
              ${this._t("electricity"===this._deviceKind()?"power_sensor":"flow_sensor")}
            </button>
            ${this._freeCandidates("").length?B`<button @click=${()=>this._dialog={kind:"replace",stat:e.stat}}>
                  ${this._t("replace_with")}
                </button>`:B`<button disabled title=${this._t("replace_none")}>${this._t("replace_with")}</button>
                  <p class="hint replace-none">${this._t("replace_none")}</p>`}
            <button @click=${()=>this._openSum({origin:e.stat})}>${this._t("sum_create")}</button>
            ${this._offersRest(e.stat)?this._restEntry(e.stat,"rest_create"):U}
            ${this._offersSolarSetup(e.stat)?B`<button @click=${()=>this._openSolarSetup(e.stat)}>${this._t("solar_setup")}</button>`:U}
            ${this._canUseHomeMeter(e.stat)?B`<button
                  @click=${()=>{this._close(),this._change({type:"use_as_home_meter",stat:e.stat})}}
                >
                  ${this._t("use_as_home_meter")}
                </button>`:U}
            <button
              class="danger"
              @click=${()=>{this._close(),this._selected===e.stat&&(this._selected=null),this._change({type:"remove",stat:e.stat,...this._kind()})}}
            >
              ${this._t("remove")}
            </button>
            ${t.some(t=>t.included_in_stat===e.stat)?B`<p class="hint">${this._t("remove_hint")}</p>`:U}
            ${this._closeButton()}
          </div>`}case"move":{const s=this._name(e.stat,t),r=[...Se(t,e.stat,null)?[null]:[],...Ee(t,e.stat).filter(e=>!this._isRest(e))];return B`<h2>${this._t("move_title",{name:s})}</h2>
          ${this._targetList(r,t=>{this._close(),this._change({type:"move",stat:e.stat,parent:t,...this._kind()})})}
          <div class="dialog-actions">
            ${this._closeButton()}
          </div>`}case"add":{const s=this._candidates().find(t=>t.stat===e.stat),r=s?.name||e.stat,n=[null,...t.map(e=>e.stat_consumption).filter(e=>!this._isRest(e))];return B`<h2>${this._t("add_title",{name:r})}</h2>
          ${s?.power?B`<p class="hint">
                ${this._t("electricity"===this._deviceKind()?"with_power":"with_flow",{entity:s.power})}
              </p>`:U}
          ${this._targetList(n,t=>{this._close(),this._addCandidate(e.stat,t)})}
          <div class="dialog-actions">
            ${this._closeButton()}
          </div>`}case"replace":{const s=this._name(e.stat,t),r=this._heldLast(this._freeCandidates(""),e.stat);return B`<h2>${this._t("replace_title",{name:s})}</h2>
          <p class="hint">${this._t("replace_hint")}</p>
          ${0===r.length?B`<p class="empty">${this._t(this._tabKey("no_candidates"))}</p>`:B`<ul class="targets">
                ${r.map(t=>B`<li>
                    <button
                      class="target"
                      data-target=${t.stat}
                      @click=${()=>{this._close(),this._replace(e.stat,t.stat,t.power)}}
                    >
                      <span class="candidate-text">
                        <span class="node-name">${t.name||t.stat}</span>
                        <span class="sub"
                          >${[this._heldText(t,e.stat),t.area_name,t.device_name,t.power?this._t("electricity"===this._deviceKind()?"with_power":"with_flow",{entity:t.power}):null].filter(Boolean).join(" · ")||t.stat}</span
                        >
                      </span>
                    </button>
                  </li>`)}
              </ul>`}
          <div class="dialog-actions">
            ${this._closeButton()}
          </div>`}case"rename":{const s=this._name(e.stat,t);return B`<h2>${this._t("rename_title",{name:s})}</h2>
          ${this._nameField(this._snapshot?.stats[e.stat]?.name??"")}
          <p class="hint">${this._t("name_hint")}</p>
          <div class="dialog-actions">
            ${this._closeButton()}
            <button
              class="primary"
              @click=${()=>{this._close(),this._change({type:"rename",stat:e.stat,name:this._renameValue.trim()||null,...this._kind()})}}
            >
              ${this._t("ok")}
            </button>
          </div>`}case"confirm":{const t=e.result;return null===t?B`<h2>${this._t("confirm_title")}</h2>
            <p>${this._t("checking")}</p>
            <div class="dialog-actions">
              ${this._closeButton("cancel","cancel")}
            </div>`:B`<h2>${this._t("confirm_title")}</h2>
          ${this._renderRestAuto(e.auto)} ${this._renderCheck(t)}
          <div class="dialog-actions">
            ${this._closeButton()}
            <button
              class="primary"
              ?disabled=${!t.valid||this._busy}
              @click=${()=>this._save(e.auto?.changes)}
            >
              ${this._busy?this._t("saving"):this._t("save")}
            </button>
          </div>`}case"backups":return B`<h2>${this._t("backups_title")}</h2>
          <p class="hint">${this._t("backups_hint")}</p>
          <div class="dialog-actions transfer-actions">
            <button @click=${()=>this._export()}>${this._t("export_current")}</button>
            <button @click=${()=>this._pickImportFile()}>${this._t("import_file")}</button>
          </div>
          ${0===e.entries.length?B`<p class="empty">${this._t("backups_empty")}</p>`:B`<ul class="backups">
                ${e.entries.map(e=>B`<li>
                    <div class="candidate-text">
                      <span class="node-name">${Fs(this.hass,e.created)}</span>
                      <span class="sub"
                        >${this._summaryText(e.summary)}${e.user_name?` · ${this._t("backup_by",{user:e.user_name})}`:""}</span
                      >
                    </div>
                    <div class="backup-actions">
                      <button @click=${()=>this._export(e)}>${this._t("export")}</button>
                      <button
                        @click=${()=>this._dialog={kind:"restore",backup:e,undo:!1}}
                      >
                        ${this._t("restore")}
                      </button>
                    </div>
                  </li>`)}
              </ul>`}
          <div class="dialog-actions">
            ${this._closeButton("close")}
          </div>`;case"restore":{const t=Fs(this.hass,e.backup.created);return B`<h2>${this._t(e.undo?"undo":"restore")}</h2>
          <p>${this._t(e.undo?"undo_confirm":"restore_confirm",{date:t})}</p>
          ${this._changes.length?B`<p class="warning">${this._t("draft_lost")}</p>`:U}
          <div class="dialog-actions">
            ${this._closeButton()}
            <button
              class="primary"
              ?disabled=${this._busy}
              @click=${()=>this._restore(e.backup)}
            >
              ${this._t("restore")}
            </button>
          </div>`}case"import":{const t=e.result,s=B`<h2>${this._t("import_title",{file:e.file})}</h2>`;return null===t?B`${s}
            <p>${this._t("checking")}</p>
            <div class="dialog-actions">
              ${this._closeButton("cancel","cancel")}
            </div>`:B`${s}
          ${t.changed?this._renderCheck(t):B`<p>${this._t("import_unchanged")}</p>`}
          ${t.changed&&this._changes.length?B`<p class="warning">${this._t("draft_lost")}</p>`:U}
          <div class="dialog-actions">
            ${this._closeButton()}
            <button
              class="primary"
              ?disabled=${!t.valid||!t.changed||this._busy}
              @click=${()=>this._import(e.document)}
            >
              ${this._t("import")}
            </button>
          </div>`}case"source":{const t=rn(e.role),s="import"===t||"export"===t||"water"===t||"gas"===t,r=e=>e.filter(e=>"grid"===e.type).length,n=!!e.stat&&r(et(this.draftSources,[{type:"unassign_source",stat:e.stat,role:e.role}]))<r(this.draftSources);return B`<h2>${e.label}</h2>
          ${e.stat?B`<p>${this._name(e.stat)}</p>`:U}
          ${e.stat&&"production"===e.role?this._renderSolarWhere(e.stat):U}
          ${e.stat?this._renderHaIssues(e.stat):U}
          ${e.stat?this._renderHints(e.stat,e.role):U}
          ${e.stat&&t&&n?B`<p class="hint">${this._t("source_last_meter")}</p>`:U}
          ${Oe(e.role)?B`<p class="hint">${this._t("battery_direction_hint")}</p>`:U}
          <div class="dialog-actions column-actions">
            ${t?B`<button
                  @click=${()=>this._dialog={kind:"assign",role:t,replace:s?e.stat:null}}
                >
                  ${this._t(e.stat&&"production"!==t&&"battery"!==t?"source_replace":"source_assign")}
                </button>`:U}
            ${e.stat&&Jr.has(e.role)?B`<button
                  @click=${()=>this._openPowerDialog({kind:"source",stat:e.stat,role:e.role})}
                >
                  ${this._t("water"===e.role||"gas"===e.role?"flow_sensor":"power_sensor")}
                </button>`:U}
            ${e.stat&&t?B`<button
                  class="danger"
                  @click=${()=>{this._close(),this._change({type:"unassign_source",stat:e.stat,role:e.role})}}
                >
                  ${this._t("source_remove")}
                </button>`:U}
            <button
              @click=${()=>{var e;this._close(),e="/config/energy",history.pushState(null,"",e),window.dispatchEvent(new CustomEvent("location-changed",{detail:{replace:!1}}))}}
            >
              ${this._t("open_energy_settings")}
            </button>
            ${this._closeButton()}
          </div>`}case"assign":return B`<h2>${this._t("assign_title",{role:this._roleLabel(e.role)})}</h2>
          <p class="hint">
            ${this._t("water"===e.role?"assign_hint_water":"gas"===e.role?"assign_hint_gas":"assign_hint")}
          </p>
          ${"import"===e.role?this._powerOnlyGridStats().map(e=>this._renderHaIssues(e)):U}
          ${this._sensorList([],t=>this._assign(e.role,t,e.replace??null))}
          <div class="dialog-actions">
            ${this._closeButton()}
          </div>`;case"battery":return B`<h2>${this._t("battery_title")}</h2>
          <p class="hint">${this._t("battery_hint",{name:this._name(e.discharge)})}</p>
          ${this._sensorList([e.discharge],t=>{this._close(),this._change({type:"assign_source",role:"battery",stat:e.discharge,stat_to:t})})}
          <div class="dialog-actions">
            ${this._closeButton()}
          </div>`;case"integral":{const t=this._info(e.stat)?.name||e.stat,s=this._deviceKind(),r="water"===s?"create_water_meter_title":"gas"===s?"create_gas_meter_title":"create_meter_title",n="water"===s?"create_water_meter_text":"gas"===s?"create_gas_meter_text":"create_meter_text";return B`<h2>${this._t(r,{name:t})}</h2>
          <p>
            ${this._t(n,{helper:this._meterName(e.stat)})}
          </p>
          <div class="dialog-actions">
            ${this._closeButton()}
            <button
              class="primary"
              ?disabled=${this._busy}
              @click=${()=>this._createMeter(e.stat)}
            >
              ${this._busy?this._t("creating"):this._t("create_meter")}
            </button>
          </div>`}case"power":return this._renderPower(e);case"menu":return B`<div class="dialog-actions column-actions">
          <button ?disabled=${!this._snapshot} @click=${()=>this._dialog={kind:"candidates"}}>
            ${this._t("free_sensors")}
          </button>
          <button ?disabled=${!this._snapshot} @click=${()=>this._openBackups(!0)}>
            ${Vt("undo")} ${this._t("undo")}
          </button>
          <button ?disabled=${!this._snapshot} @click=${()=>this._openBackups(!1)}>
            ${Vt("history")} ${this._t("backups")}
          </button>
          <button
            @click=${()=>{this._close(),this._reload()}}
          >
            ${Vt("refresh")} ${this._t("reload")}
          </button>
          ${this._closeButton("close")}
        </div>`;case"candidates":return B`${this._renderCandidates()}
          <div class="dialog-actions">
            ${this._closeButton("close")}
          </div>`;case"export":return B`<h2>${this._t("export_title")}</h2>
          <label class="check">
            <input
              type="checkbox"
              .checked=${e.hideNames}
              @change=${e=>this._dialog={kind:"export",hideNames:e.target.checked}}
            />
            ${this._t("export_hide_names")}
          </label>
          <p class="hint">${this._t("export_hide_hint")}</p>
          <div class="dialog-actions">
            ${this._closeButton()}
            <button class="primary" @click=${()=>{this._saveImage(e.hideNames)}}>
              ${this._t("export_save")}
            </button>
          </div>`;case"group":{const t=this._groups.find(t=>t.id===e.id);return B`${t?B`<h2>${t.name}</h2>
                <p class="hint">${this._devicesText(t.id)}</p>`:U}
          <div class="dialog-actions column-actions">
            ${t?B`<button
                    @click=${()=>{this._renameValue=t.name,this._dialog={kind:"group_rename",id:t.id}}}
                  >
                    ${this._t("rename")}
                  </button>
                  <button
                    @click=${()=>{this._close(),this._change({type:"dissolve_group",id:t.id,...this._kind()})}}
                  >
                    ${this._t("group_dissolve")}
                  </button>
                  <button @click=${()=>this._openSum({group:t.id})}>${this._t("sum_create")}</button>`:U}
            ${this._closeButton("close")}
          </div>`}case"group_rename":{const t=this._groups.find(t=>t.id===e.id),s=this._renameValue.trim(),r=""!==s&&this._groups.some(r=>r.id!==e.id&&r.parent===t?.parent&&r.name===s);return B`<h2>${this._t("rename_title",{name:t?.name??""})}</h2>
          ${this._nameField()}
          ${r?this._nameTakenWarning(s):U}
          <div class="dialog-actions">
            ${this._closeButton()}
            <button
              class="primary"
              ?disabled=${!t||!s||r||s===t.name}
              @click=${()=>{this._close(),this._change({type:"rename_group",id:e.id,name:s,...this._kind()})}}
            >
              ${this._t("ok")}
            </button>
          </div>`}case"sum":return this._renderSum(e);case"untracked":return B`<h2>${this._t("rest_menu_title",{parent:this._restParentName(e.parent)})}</h2>
          ${e.parent===us?this._renderHints(us):U}
          <div class="dialog-actions column-actions">
            ${this._restEntry(e.parent,"rest_create_here")} ${this._closeButton()}
          </div>`;case"rest":return this._renderRest(e);case"solar":return this._renderSolar(e);case"solar_pick":{const s=t.filter(t=>null!==this._solarDrop(e.solar,t.stat_consumption));return B`<h2>${this._t("solar_pick_title",{solar:this._solarName(e.solar)})}</h2>
          <p class="hint">
            ${s.length?this._t("solar_pick_hint"):this._t("solar_pick_none",{solar:this._solarName(e.solar)})}
          </p>
          <div class="dialog-actions column-actions">
            ${null!==this._solarDrop(e.solar,st)?B`<button
                  class="solar-choice"
                  @click=${()=>{this._close(),this._putSolar(e.solar,st)}}
                >
                  ${this._t("solar_place_home")}
                </button>`:U}
            ${s.map(s=>B`<button
                class="solar-choice"
                @click=${()=>{this._close(),this._putSolar(e.solar,s.stat_consumption)}}
              >
                ${this._name(s.stat_consumption,t)}
              </button>`)}
            ${this._closeButton("cancel","cancel")}
          </div>`}case"solar_place":{const s=this._solarName(e.solar),r=this._name(e.stat,t),n=(this._snapshot?.solar_counted?.[e.stat]??[]).includes(e.solar);return B`<h2>${s}</h2>
          <p>${this._t("solar_place_text",{solar:s,device:r})}</p>
          <p class="hint">${this._t("solar_place_move")}</p>
          ${n?B`<p class="hint">${this._t("solar_place_replace_hint",{device:r})}</p>`:U}
          <div class="dialog-actions column-actions">
            <button @click=${()=>this._dialog={kind:"solar_pick",solar:e.solar}}>
              ${this._t("solar_block_move")}
            </button>
            <button
              class="solar-unplace"
              @click=${()=>{this._close(),this._placeSolar(e.solar,null)}}
            >
              ${this._t("solar_place_remove")}
            </button>
            ${n?B`<button @click=${()=>this._dialog={kind:"replace",stat:e.stat}}>
                  ${this._t("replace_with")}
                </button>`:U}
            ${this._closeButton("cancel","cancel")}
          </div>`}case"group_name":{const e=this._renameValue.trim(),t=this._selectionParent(),s=""!==e&&this._groups.some(s=>s.parent===t&&s.name===e);return B`<h2>${this._t("group_name_title")}</h2>
          ${this._nameField()}
          ${s?this._nameTakenWarning(e):U}
          <div class="dialog-actions">
            ${this._closeButton()}
            <button class="primary" ?disabled=${!e||s} @click=${()=>this._groupSelection(e)}>
              ${this._t("ok")}
            </button>
          </div>`}case"discard":return B`<h2>${this._t("discard_title")}</h2>
          <p>${this._t("discard_confirm",{count:Ls(this.hass,this._changeCount())})}</p>
          <div class="dialog-actions">
            ${this._closeButton("cancel","cancel")}
            <button
              class="danger"
              @click=${()=>{this._close(),this._discard()}}
            >
              ${this._t("discard")}
            </button>
          </div>`;case"details":return B`${this._renderDetails()}
          <div class="dialog-actions">
            ${this._selected?B`<button
                  @click=${()=>this._dialog={kind:"actions",stat:this._selected}}
                >
                  ${this._t("actions",{name:this._name(this._selected)})}
                </button>`:U}
            ${this._closeButton("close")}
          </div>`}}static styles=i`
    :host {
      display: flex;
      flex-direction: column;
      min-height: 100vh;
      background: var(--primary-background-color);
      color: var(--primary-text-color);
      font-family: var(--paper-font-body1_-_font-family, Roboto, sans-serif);
      box-sizing: border-box;
      container: panel / inline-size;
    }
    /* A phone: the panel is exactly as tall as the room between the system bars,
       so the diagram gets what header, tabs, search and footer leave, without
       scrolling the page. Home Assistant pads its custom-panel container by the
       safe-area insets (0 in a browser), so the panel leaves them out. */
    :host([narrow]) {
      height: calc(100vh - var(--safe-area-inset-top, 0px) - var(--safe-area-inset-bottom, 0px));
      height: calc(100dvh - var(--safe-area-inset-top, 0px) - var(--safe-area-inset-bottom, 0px));
      min-height: 0;
    }
    .header {
      display: flex;
      align-items: center;
      gap: 8px;
      height: var(--header-height, 56px);
      padding: 0 12px;
      background: var(--app-header-background-color, var(--primary-color));
      color: var(--app-header-text-color, var(--text-primary-color, #fff));
      position: sticky;
      top: 0;
      z-index: 2;
    }
    h1 {
      flex: 1;
      margin: 0 4px;
      font-size: 20px;
      font-weight: 400;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .header-actions {
      display: flex;
      gap: 4px;
      flex-wrap: wrap;
      justify-content: flex-end;
    }
    .header button {
      color: inherit;
      border-color: transparent;
      background: transparent;
    }
    button {
      font: inherit;
      color: var(--primary-color);
      background: transparent;
      border: 1px solid var(--divider-color);
      border-radius: 8px;
      padding: 6px 12px;
      cursor: pointer;
    }
    button:disabled {
      opacity: 0.5;
      cursor: default;
    }
    button.primary {
      background: var(--primary-color);
      border-color: var(--primary-color);
      color: var(--text-primary-color, #fff);
    }
    button.danger {
      color: var(--error-color);
    }
    button.icon {
      border: none;
      padding: 4px 8px;
      line-height: 1;
    }
    button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
    }
    .mdi {
      width: 20px;
      height: 20px;
      fill: currentColor;
      flex: none;
    }
    .home .mdi {
      color: var(--secondary-text-color);
    }
    button.link {
      border: none;
      padding: 0;
      text-decoration: underline;
    }
    .tabs {
      display: flex;
      gap: 4px;
      padding: 12px 16px 0;
    }
    .news {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 12px 16px 0;
      padding: 6px 4px 6px 12px;
      border-left: 3px solid var(--info-color, #039be5);
      border-radius: 4px;
      background: color-mix(in srgb, var(--info-color, #039be5) 10%, transparent);
      font-size: 14px;
    }
    .news span {
      flex: 1;
    }
    .news a {
      color: var(--primary-color);
      white-space: nowrap;
    }
    .tabs button {
      border: none;
      border-bottom: 2px solid transparent;
      border-radius: 0;
      color: var(--secondary-text-color);
      padding: 8px 12px;
    }
    .tabs button.active {
      color: var(--primary-color);
      border-bottom-color: var(--primary-color);
    }
    .content {
      flex: 1;
      display: grid;
      grid-template-columns: minmax(240px, 1fr) minmax(360px, 3fr) minmax(240px, 1fr);
      grid-template-areas: "free main details";
      gap: 16px;
      padding: 16px;
      align-items: start;
    }
    .content > .free {
      grid-area: free;
    }
    .content > .main {
      grid-area: main;
    }
    .content > .details {
      grid-area: details;
    }
    /* Not enough room for three columns: details go below the free sensors. */
    @container panel (max-width: 960px) {
      .content {
        grid-template-columns: minmax(220px, 1fr) minmax(0, 2.5fr);
        grid-template-areas:
          "free main"
          "details main";
      }
    }
    /* Folded free sensors: a slim strip; the diagram gets the room. */
    .content.free-collapsed {
      /* Details as wide as with the free sensors open (a fifth); the rest is the diagram's. */
      grid-template-columns: auto minmax(360px, 1fr) minmax(240px, 20%);
    }
    @container panel (max-width: 960px) {
      .content.free-collapsed {
        grid-template-columns: auto minmax(0, 1fr);
        grid-template-areas:
          "free main"
          "free details";
      }
    }
    .free-strip {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      padding: 10px 6px;
      border: 1px solid var(--divider-color);
      border-radius: var(--ha-card-border-radius, 12px);
      background: var(--card-background-color);
      color: var(--primary-text-color);
      cursor: pointer;
      font: inherit;
    }
    .free-strip .mdi {
      width: 20px;
      height: 20px;
    }
    .free-strip-label {
      writing-mode: vertical-rl;
      transform: rotate(180deg);
      font-weight: 500;
    }
    .free-strip-count {
      min-width: 20px;
      padding: 1px 6px;
      border-radius: 10px;
      background: var(--secondary-background-color);
      color: var(--secondary-text-color);
      font-size: 12px;
      text-align: center;
    }
    .card-header .fold {
      margin-left: auto;
    }
    .content.narrow {
      grid-template-columns: 1fr;
      grid-template-rows: minmax(0, 1fr);
      grid-template-areas: "main";
      align-items: stretch;
      min-height: 0;
      padding: 8px;
      gap: 8px;
    }
    .narrow .diagram-card {
      display: flex;
      flex-direction: column;
      min-height: 0;
      flex: 1 1 auto;
      padding-top: 8px;
    }
    /* The tab already names the diagram. */
    .narrow .diagram-card .card-header h2 {
      display: none;
    }
    /* The periods share one line, also with longer words (French). */
    .narrow .periods {
      margin-left: 0;
      flex: 1 1 100%;
    }
    .narrow .periods button {
      flex: 1 1 auto;
      padding: 4px 6px;
      font-size: 14px;
      white-space: nowrap;
    }
    :host([narrow]) .tabs {
      padding: 4px 8px 0;
    }
    .column {
      display: flex;
      flex-direction: column;
      gap: 16px;
      min-width: 0;
    }
    .card {
      background: var(--card-background-color, var(--ha-card-background));
      border-radius: var(--ha-card-border-radius, 12px);
      border: 1px solid var(--divider-color);
      padding: 12px 16px;
    }
    .card-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    h2 {
      margin: 0;
      font-size: 18px;
      font-weight: 500;
    }
    /* Long names without spaces (a statistic id) wrap instead of overflowing. */
    dialog h2,
    dialog p,
    dialog .node-name,
    .card-header h2,
    .targets button {
      overflow-wrap: anywhere;
      min-width: 0;
    }
    h3 {
      font-size: 15px;
      margin: 12px 0 4px;
    }
    .hint,
    .sub,
    .empty {
      color: var(--secondary-text-color);
      font-size: 13px;
    }
    .message {
      padding: 32px 16px;
      text-align: center;
    }
    .error,
    .issues .error {
      color: var(--error-color);
    }
    .warning,
    .issues .warning {
      color: var(--warning-color);
    }
    .source {
      display: flex;
      flex-direction: column;
      padding: 6px 10px;
      border-radius: 8px;
      background: var(--secondary-background-color);
    }
    .source-role {
      font-size: 12px;
      color: var(--secondary-text-color);
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .home,
    .node,
    .untracked {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px 8px;
      border-radius: 8px;
      min-height: 32px;
    }
    .home {
      margin-top: 8px;
      font-weight: 500;
      border: 1px dashed transparent;
    }
    .node {
      cursor: grab;
    }
    .node:hover {
      background: var(--secondary-background-color);
    }
    .node.selected {
      background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.15);
    }
    .drop {
      outline: 2px dashed var(--primary-color);
      outline-offset: -2px;
    }
    .node.has-error .node-name {
      color: var(--error-color);
    }
    .untracked {
      color: var(--secondary-text-color);
      font-style: italic;
    }
    .toggle {
      width: 24px;
      flex: none;
      text-align: center;
    }
    .node-name {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .node-power {
      color: var(--secondary-text-color);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 18px;
      height: 18px;
      border-radius: 50%;
      font-size: 12px;
      font-weight: 700;
      background: var(--warning-color);
      color: #fff;
    }
    .has-error .badge {
      background: var(--error-color);
    }
    /* A hint only explains: an outline «i», unlike the filled «!» of checks and warnings. */
    .hint-mark {
      display: inline-flex;
      flex: none;
      align-items: center;
      justify-content: center;
      box-sizing: border-box;
      width: 18px;
      height: 18px;
      border-radius: 50%;
      border: 1.5px solid var(--info-color, #039be5);
      color: var(--info-color, #039be5);
      background: transparent;
      font: italic 700 12px/1 Georgia, "Times New Roman", serif;
    }
    .hint-line p {
      margin: 8px 0 0;
    }
    .hint-line p .hint-mark {
      margin-right: 4px;
      vertical-align: -3px;
    }
    .hint-line a.readme {
      color: var(--primary-color);
      white-space: nowrap;
    }
    .children-solar {
      margin: 4px 0 0;
    }
    input[type="search"],
    input[type="text"],
    select.power-picker {
      width: 100%;
      box-sizing: border-box;
      margin: 8px 0;
      padding: 8px;
      border-radius: 8px;
      border: 1px solid var(--divider-color);
      background: var(--primary-background-color);
      color: var(--primary-text-color);
      font: inherit;
    }
    .candidates li,
    .backups li,
    .sum-members li {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 0;
      border-bottom: 1px solid var(--divider-color);
    }
    .backup-actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 4px;
    }
    /* Two long buttons: they wrap on phones instead of overflowing. */
    .transfer-actions {
      flex-wrap: wrap;
    }
    .candidate {
      cursor: grab;
    }
    /* Free sensors a meter already counts, folded below the others. */
    .contained {
      margin-top: 12px;
    }
    .contained summary {
      cursor: pointer;
      font-weight: 500;
    }
    .contained-count {
      color: var(--secondary-text-color);
      font-weight: normal;
    }
    .candidate-text {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-width: 0;
    }
    /* Names wrap in narrow columns; the line below them is cut. */
    .candidate-text .node-name {
      white-space: normal;
      overflow-wrap: anywhere;
    }
    .candidate-text .sub {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    dl {
      display: grid;
      /* Long labels wrap instead of squeezing the values to one letter. */
      grid-template-columns: fit-content(45%) minmax(0, 1fr);
      gap: 4px 12px;
      margin: 12px 0 0;
      font-size: 14px;
    }
    dt {
      color: var(--secondary-text-color);
    }
    dd {
      margin: 0;
      overflow-wrap: anywhere;
    }
    .diagram-card {
      padding-bottom: 0;
      overflow: hidden;
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }
    .diagram-card .card-header {
      flex-wrap: wrap;
    }
    .periods,
    .orientation {
      display: flex;
    }
    .periods {
      margin-left: auto;
    }
    .orientation {
      margin-right: 4px;
    }
    .periods button,
    .orientation button {
      border-radius: 0;
      margin-left: -1px;
      padding: 4px 10px;
      color: var(--primary-text-color);
    }
    .periods button:first-child,
    .orientation button:first-child {
      border-radius: 8px 0 0 8px;
    }
    .periods button:last-child,
    .orientation button:last-child {
      border-radius: 0 8px 8px 0;
    }
    /* Top right, above the menu button: the name never runs under it. */
    .block .type-mark {
      position: absolute;
      top: 4px;
      right: 8px;
      line-height: 0;
      color: var(--secondary-text-color);
    }
    .block .type-icon {
      width: 14px;
      height: 14px;
    }
    .block .suggestion {
      position: absolute;
      top: 4px;
      right: 36px;
      color: var(--warning-color, #ffa600);
    }
    .block .suggestion .mdi,
    .suggestion-line .mdi,
    .apply-all .mdi {
      width: 16px;
      height: 16px;
      vertical-align: -3px;
      fill: currentColor;
    }
    .block.suggested {
      border-style: dashed;
    }
    label.check {
      display: flex;
      gap: 8px;
      align-items: center;
      margin: 8px 0;
    }
    .power-variant-hint {
      margin: 0 0 8px 24px;
    }
    fieldset.solar-methods,
    fieldset.solar-sources {
      border: none;
      margin: 0;
      padding: 0;
      min-width: 0;
    }
    fieldset.solar-methods > legend,
    fieldset.solar-sources > legend {
      font-weight: 500;
      font-size: 1.17em;
      margin: 16px 0 8px;
      padding: 0;
    }
    .solar-method,
    .solar-input {
      margin: 0 0 8px;
    }
    .solar-method label.check {
      margin-bottom: 0;
    }
    .solar-method .hint,
    .solar-input .hint {
      margin: 0 0 0 24px;
    }
    .solar-method.not-offered {
      opacity: 0.7;
    }
    .solar-method.unverified .solar-method-status {
      color: var(--warning-color, #ffa600);
    }
    .solar-suggested {
      font-size: 0.85em;
      padding: 0 6px;
      border-radius: 8px;
      background: var(--primary-color);
      color: var(--text-primary-color, #fff);
    }
    .solar-input-head {
      display: flex;
      gap: 12px;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
    }
    .solar-input .hint.solar-evidence {
      margin-left: 0;
    }
    .solar-sparkline {
      color: var(--primary-color);
      flex: none;
    }
    .solar-sparkline .drop {
      fill: var(--error-color, #db4437);
    }
    .solar-picker {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin: 8px 0;
    }
    /*
     * A sensor without a name (disabled, so without a state) shows its entity
     * ID, which has no spaces: it wraps, so the setup never scrolls sideways
     * on a phone.
     */
    .solar-input-name,
    .solar-helpers label,
    .solar-picker,
    .solar-why {
      overflow-wrap: anywhere;
      min-width: 0;
    }
    .solar-picker select,
    .solar-helpers input {
      max-width: 100%;
      min-width: 0;
      box-sizing: border-box;
    }
    .solar-live,
    .solar-above-live {
      font-weight: 500;
    }
    .solar-above-row {
      margin: 0 0 12px;
      padding: 8px 12px;
      border: 1px solid var(--divider-color, #ddd);
      border-radius: 8px;
    }
    .solar-above-row label.check,
    .solar-above-row p {
      margin: 0 0 4px;
    }
    .solar-above-row label.check {
      font-weight: 500;
    }
    .solar-above-why.unclear {
      color: var(--warning-color, #ffa600);
    }
    .solar-above-check summary {
      cursor: pointer;
      font-weight: 500;
    }
    .solar-above-check li {
      margin-bottom: 4px;
    }
    .solar-why {
      margin-right: auto;
      align-self: center;
    }
    .periods button.active,
    .coverage-toggle.active,
    .types-toggle.active,
    .orientation button.active {
      background: var(--primary-color);
      border-color: var(--primary-color);
      color: var(--text-primary-color, #fff);
    }
    .hint .loading {
      font-style: italic;
    }
    .toolbar button.icon {
      font-size: 18px;
      min-width: 32px;
      border: 1px solid var(--divider-color);
    }
    .viewport {
      /* Contrast colours, derived from the theme so light and dark both work. */
      --block-bg: var(--card-background-color, var(--primary-background-color));
      --block-border: color-mix(in srgb, var(--primary-text-color) 35%, transparent);
      --canvas-bg: color-mix(in srgb, var(--primary-text-color) 4%, var(--primary-background-color));
      --group-color: var(--accent-color, #ff9800);
      position: relative;
      overflow: hidden;
      /* Window height minus header, tabs, card header, hint and search. */
      height: calc(100vh - 365px);
      min-height: 360px;
      margin: 8px -16px 0;
      border-top: 1px solid var(--divider-color);
      touch-action: none;
      cursor: grab;
      background-color: var(--canvas-bg);
      background-image: radial-gradient(
        color-mix(in srgb, var(--primary-text-color) 18%, transparent) 1px,
        transparent 1px
      );
      background-size: 20px 20px;
    }
    /* A phone: the diagram takes the height left over (see :host([narrow])). */
    .narrow .viewport {
      flex: 1 1 0;
      height: auto;
      min-height: 200px;
    }
    .canvas {
      position: absolute;
      left: 0;
      top: 0;
      transform-origin: 0 0;
    }
    .edges {
      position: absolute;
      left: 0;
      top: 0;
      overflow: visible;
      pointer-events: none;
    }
    .block {
      position: absolute;
      box-sizing: border-box;
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 6px 4px 6px 12px;
      border-radius: 10px;
      border: 1px solid var(--block-border);
      background: var(--block-bg);
      color: var(--primary-text-color);
      font-size: 14px;
      text-align: left;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
    }
    .block-text {
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-self: stretch;
      flex: 1;
      min-width: 0;
      gap: 2px;
    }
    .block .node-name {
      flex: none;
      white-space: normal;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      line-height: 1.25;
      font-size: 14px;
      font-weight: 500;
    }
    .block .sub {
      font-size: 13px;
      color: var(--secondary-text-color);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .block.device {
      cursor: grab;
      border-left: 5px solid var(--primary-color);
      background: color-mix(in srgb, var(--primary-color) 10%, var(--block-bg));
    }
    .block.device.selected {
      border-color: var(--primary-color);
      background: color-mix(in srgb, var(--primary-color) 25%, var(--block-bg));
    }
    .block.home {
      border: 2px solid var(--primary-text-color);
      font-size: 15px;
    }
    .block.home .mdi {
      color: var(--primary-text-color);
    }
    .block.source {
      border: 1px solid var(--source-color);
      border-left: 5px solid var(--source-color);
      background: color-mix(in srgb, var(--source-color) 14%, var(--block-bg));
      padding-right: 10px;
      cursor: pointer;
      font: inherit;
      font-size: 14px;
      justify-content: flex-start;
    }
    .block.placeholder {
      border: 2px dashed var(--source-color);
      background: color-mix(in srgb, var(--source-color) 8%, transparent);
      box-shadow: none;
    }
    .block.placeholder .node-name {
      color: var(--source-color);
    }
    /* A placed solar below its device: the source's colour, dragged to move it. */
    .block.solar {
      cursor: grab;
      border: 1px solid var(--source-color);
      border-left: 5px solid var(--source-color);
      background: color-mix(in srgb, var(--source-color) 14%, var(--block-bg));
    }
    .block.solar .mdi,
    .solar-block .mdi,
    .free-strip-solar .mdi {
      color: var(--energy-solar-color, #ff9800);
    }
    .solar-block {
      display: flex;
      align-items: center;
      gap: 8px;
      border-left: 4px solid var(--energy-solar-color, #ff9800);
    }
    /* The text takes the line; the button goes below it in a narrow column. */
    .solar-block {
      flex-wrap: wrap;
    }
    .solar-block .candidate-text {
      flex: 1 1 10em;
    }
    .solar-block .solar-pick {
      margin-left: auto;
      flex: none;
    }
    .solar-howto {
      margin: 8px 0;
    }
    .solar-where {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .solar-where .mdi {
      color: var(--energy-solar-color, #ff9800);
    }
    .solar-howto summary {
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .solar-howto .mdi {
      color: var(--energy-solar-color, #ff9800);
    }
    .block.untracked {
      border: 2px dashed var(--block-border);
      background: transparent;
      box-shadow: none;
    }
    .block.untracked .node-name {
      font-style: italic;
      font-weight: 400;
      color: var(--secondary-text-color);
    }
    /* The untracked block and Home open the menu that makes a rest device. */
    .block.has-menu {
      cursor: pointer;
    }
    .block.untracked.has-menu:hover {
      border-color: var(--primary-color);
    }
    .block.has-menu:focus-visible {
      outline: 2px solid var(--primary-color);
      outline-offset: 2px;
    }
    /* A rest device is not dragged: it moves with its parent. */
    .block.device.rest {
      cursor: pointer;
    }
    .block .rest-mark {
      color: var(--primary-color);
    }
    .block .toggle {
      width: auto;
      padding: 2px 4px;
      color: var(--primary-text-color);
    }
    .dragging .block.device:not(.can-drop):not(.dragged),
    .dragging .block.group:not(.can-drop):not(.dragged),
    .dragging .block.home:not(.can-drop) {
      opacity: 0.45;
    }
    /* Groups: dashed in the group colour; a frame around an expanded one. */
    .block.group {
      cursor: grab;
      border: 2px dashed var(--group-color);
      background: color-mix(in srgb, var(--group-color) 10%, var(--block-bg));
    }
    .block.group.header {
      box-shadow: none;
    }
    .frame {
      position: absolute;
      box-sizing: border-box;
      border: 2px dashed var(--group-color);
      border-radius: 14px;
      background: color-mix(in srgb, var(--group-color) 5%, transparent);
    }
    .frame.can-drop {
      border-color: var(--primary-color);
    }
    .frame.drop {
      border-style: solid;
      border-color: var(--primary-color);
      background: color-mix(in srgb, var(--primary-color) 12%, transparent);
    }
    .block.multi {
      outline: 3px solid var(--group-color);
      outline-offset: 3px;
    }
    .select-mode.active {
      background: var(--primary-color);
      border-color: var(--primary-color);
      color: var(--text-primary-color, #fff);
    }
    .block.can-drop {
      outline: 2px dashed var(--primary-color);
      outline-offset: 3px;
    }
    .block.drop {
      outline: 3px solid var(--primary-color);
      outline-offset: 3px;
      background: color-mix(in srgb, var(--primary-color) 35%, var(--block-bg));
    }
    .block.dragged {
      opacity: 0.35;
      border-style: dashed;
    }
    .block.has-error {
      border-color: var(--error-color);
    }
    .block.dim {
      opacity: 0.35;
    }
    .block.match {
      outline: 2px solid var(--primary-color);
      outline-offset: 3px;
    }
    .block.match.current {
      outline-width: 4px;
    }
    .find {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-top: 8px;
    }
    .find input {
      flex: 0 1 260px;
      min-width: 0;
    }
    .narrow .find input {
      flex: 1 1 auto;
      margin: 0;
    }
    .find .tools-toggle.active,
    .find .help-toggle.active {
      background: var(--primary-color);
      border-color: var(--primary-color);
      color: var(--text-primary-color, #fff);
    }
    .find .help-toggle {
      border: 1px solid var(--divider-color);
      min-width: 32px;
      align-self: stretch;
    }
    .find .tools-toggle {
      white-space: nowrap;
      align-self: stretch;
    }
    .find-count {
      color: var(--secondary-text-color);
      font-size: 13px;
    }
    /* Sticks to the bottom of the panel, next to (not under) the sidebar. */
    .footer {
      position: sticky;
      bottom: 0;
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 8px;
      padding: 12px 16px;
      /* In the companion app the page runs under the phone's navigation bar; Home
         Assistant sets this inset to its height there and to 0 in a browser. */
      padding-bottom: calc(12px + var(--safe-area-inset-bottom, 0px));
      background: var(--card-background-color, var(--primary-background-color));
      border-top: 1px solid var(--divider-color);
      z-index: 2;
    }
    .footer {
      flex-wrap: wrap;
    }
    .footer .count,
    .footer .selection {
      flex: 1;
    }
    /* The count stays on screen: on a phone the buttons wrap below it. */
    .footer .selection {
      display: flex;
      flex: 1 1 auto;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }
    /* Why Group is disabled, visible without hovering (touch). */
    .footer .group-hint {
      flex-basis: 100%;
      color: var(--secondary-text-color);
      font-size: 13px;
    }
    /* A phone: compact, so the draft bar usually fits on one line. The panel
       already ends above the navigation bar (see :host([narrow])). */
    :host([narrow]) .footer {
      gap: 6px;
      padding: 8px;
    }
    :host([narrow]) .footer button {
      padding: 6px 10px;
    }
    :host([narrow]) .footer .count {
      font-size: 14px;
    }
    /* On a phone «Undo change» is its icon (the label stays for screen readers). */
    :host([narrow]) .undo-change .label {
      display: none;
    }
    .footer .blocked {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      color: var(--error-color);
    }
    .kept-note {
      display: flex;
      align-items: flex-start;
      gap: 6px;
      color: var(--secondary-text-color);
    }
    .kept-note .mdi {
      flex: none;
      width: 18px;
      height: 18px;
      color: var(--warning-color, #ffa600);
    }
    ul.issues button.link {
      margin-left: 4px;
    }
    dialog label {
      display: block;
      margin-top: 12px;
    }
    .rejected {
      color: var(--error-color);
      overflow-wrap: anywhere;
    }
    dialog {
      box-sizing: border-box;
      border: none;
      border-radius: 16px;
      padding: 20px;
      width: min(480px, calc(100vw - 32px));
      max-height: calc(100vh - 64px);
      background: var(--card-background-color, var(--primary-background-color));
      color: var(--primary-text-color);
    }
    dialog::backdrop {
      background: rgba(0, 0, 0, 0.4);
    }
    dialog .card {
      border: none;
      padding: 0;
    }
    .dialog-actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 16px;
    }
    .column-actions {
      flex-direction: column;
      align-items: stretch;
    }
    .sum-add {
      margin-top: 8px;
    }
    /* The reason a sensor cannot be summed may be long: it wraps. */
    .sum-member .candidate-text .sub {
      white-space: normal;
    }
    .targets {
      max-height: 50vh;
      overflow: auto;
      margin-top: 12px;
    }
    .targets button {
      width: 100%;
      text-align: left;
      margin-bottom: 4px;
      color: var(--primary-text-color);
    }
    .diff li,
    .issues li {
      padding: 2px 0;
    }
    .diff {
      margin: 12px 0;
      padding-left: 18px;
      list-style: disc;
    }
    /* Only a message: taps go through to the buttons below it. */
    .toast {
      position: fixed;
      left: 50%;
      bottom: calc(16px + var(--safe-area-inset-bottom, 0px));
      transform: translateX(-50%);
      box-sizing: border-box;
      width: max-content;
      max-width: calc(100vw - 32px);
      padding: 10px 16px;
      border-radius: 8px;
      background: var(--primary-text-color);
      color: var(--primary-background-color);
      z-index: 3;
      pointer-events: none;
    }
    /* Above the footer, whose measured height includes the navigation bar. */
    .toast.over-footer {
      bottom: calc(var(--efm-footer-height, 0px) + 12px);
    }
    /* On a phone the footer ends above the navigation bar, which the toast,
       fixed to the screen, has to add. */
    :host([narrow]) .toast.over-footer {
      bottom: calc(var(--efm-footer-height, 0px) + var(--safe-area-inset-bottom, 0px) + 12px);
    }
  `}customElements.get(Dr)||customElements.define(Dr,dn);export{Tr as DOMAIN,dn as EnergyFlowMapperPanel,Ir as FIND_ZOOM,jr as MAX_ZOOM,Pr as MIN_ZOOM,Dr as PANEL_TAG,Wr as TABS,Hr as TOAST_MS,Gr as TOUCH_DRAG_LIFT,Rr as TOUCH_DRAG_SCALE,rn as assignRole,an as downloadBlob,on as downloadJson,Bs as errorText,nn as fileStamp};
