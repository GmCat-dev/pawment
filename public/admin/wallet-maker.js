/* "Make me a new wallet": Ethereum family (Ethereum, Base, BNB Smart Chain, Polygon) + Bitcoin + Litecoin + Cardano + TRON.
   Runs ONLY in the owner's browser: 12 recovery words (BIP39) from the browser's own random numbers, then the first
   address on Trust Wallet's / MetaMask's path m/44'/60'/0'/0/0, and Bitcoin / Litecoin account PUBLIC keys on
   m/84'/0'/0' and m/84'/2'/0' (zpub, like Trust Wallet), and the Cardano account PUBLIC key on m/1852'/1815'/0' (Icarus), and the TRON
   address on m/44'/195'/0'/0/0. The words and private keys never leave this page; the server
   only ever gets the 0x address and the public keys. No outside libraries: Web Crypto (random, SHA-256, PBKDF2, HMAC-SHA512) + BigInt maths. */
(function (root) {
  'use strict';
  var WORDS = 'abandon ability able about above absent absorb abstract absurd abuse access accident account accuse achieve acid acoustic acquire across act action actor actress actual adapt add addict address adjust admit adult advance advice aerobic affair afford afraid again age agent agree ahead aim air airport aisle alarm album alcohol alert alien all alley allow almost alone alpha already also alter always amateur amazing among amount amused analyst anchor ancient anger angle angry animal ankle announce annual another answer antenna antique anxiety any apart apology appear apple approve april arch arctic area arena argue arm armed armor army around arrange arrest arrive arrow art artefact artist artwork ask aspect assault asset assist assume asthma athlete atom attack attend attitude attract auction audit august aunt author auto autumn average avocado avoid awake aware away awesome awful awkward axis baby bachelor bacon badge bag balance balcony ball bamboo banana banner bar barely bargain barrel base basic basket battle beach bean beauty because become beef before begin behave behind believe below belt bench benefit best betray better between beyond bicycle bid bike bind biology bird birth bitter black blade blame blanket blast bleak bless blind blood blossom blouse blue blur blush board boat body boil bomb bone bonus book boost border boring borrow boss bottom bounce box boy bracket brain brand brass brave bread breeze brick bridge brief bright bring brisk broccoli broken bronze broom brother brown brush bubble buddy budget buffalo build bulb bulk bullet bundle bunker burden burger burst bus business busy butter buyer buzz cabbage cabin cable cactus cage cake call calm camera camp can canal cancel candy cannon canoe canvas canyon capable capital captain car carbon card cargo carpet carry cart case cash casino castle casual cat catalog catch category cattle caught cause caution cave ceiling celery cement census century cereal certain chair chalk champion change chaos chapter charge chase chat cheap check cheese chef cherry chest chicken chief child chimney choice choose chronic chuckle chunk churn cigar cinnamon circle citizen city civil claim clap clarify claw clay clean clerk clever click client cliff climb clinic clip clock clog close cloth cloud clown club clump cluster clutch coach coast coconut code coffee coil coin collect color column combine come comfort comic common company concert conduct confirm congress connect consider control convince cook cool copper copy coral core corn correct cost cotton couch country couple course cousin cover coyote crack cradle craft cram crane crash crater crawl crazy cream credit creek crew cricket crime crisp critic crop cross crouch crowd crucial cruel cruise crumble crunch crush cry crystal cube culture cup cupboard curious current curtain curve cushion custom cute cycle dad damage damp dance danger daring dash daughter dawn day deal debate debris decade december decide decline decorate decrease deer defense define defy degree delay deliver demand demise denial dentist deny depart depend deposit depth deputy derive describe desert design desk despair destroy detail detect develop device devote diagram dial diamond diary dice diesel diet differ digital dignity dilemma dinner dinosaur direct dirt disagree discover disease dish dismiss disorder display distance divert divide divorce dizzy doctor document dog doll dolphin domain donate donkey donor door dose double dove draft dragon drama drastic draw dream dress drift drill drink drip drive drop drum dry duck dumb dune during dust dutch duty dwarf dynamic eager eagle early earn earth easily east easy echo ecology economy edge edit educate effort egg eight either elbow elder electric elegant element elephant elevator elite else embark embody embrace emerge emotion employ empower empty enable enact end endless endorse enemy energy enforce engage engine enhance enjoy enlist enough enrich enroll ensure enter entire entry envelope episode equal equip era erase erode erosion error erupt escape essay essence estate eternal ethics evidence evil evoke evolve exact example excess exchange excite exclude excuse execute exercise exhaust exhibit exile exist exit exotic expand expect expire explain expose express extend extra eye eyebrow fabric face faculty fade faint faith fall false fame family famous fan fancy fantasy farm fashion fat fatal father fatigue fault favorite feature february federal fee feed feel female fence festival fetch fever few fiber fiction field figure file film filter final find fine finger finish fire firm first fiscal fish fit fitness fix flag flame flash flat flavor flee flight flip float flock floor flower fluid flush fly foam focus fog foil fold follow food foot force forest forget fork fortune forum forward fossil foster found fox fragile frame frequent fresh friend fringe frog front frost frown frozen fruit fuel fun funny furnace fury future gadget gain galaxy gallery game gap garage garbage garden garlic garment gas gasp gate gather gauge gaze general genius genre gentle genuine gesture ghost giant gift giggle ginger giraffe girl give glad glance glare glass glide glimpse globe gloom glory glove glow glue goat goddess gold good goose gorilla gospel gossip govern gown grab grace grain grant grape grass gravity great green grid grief grit grocery group grow grunt guard guess guide guilt guitar gun gym habit hair half hammer hamster hand happy harbor hard harsh harvest hat have hawk hazard head health heart heavy hedgehog height hello helmet help hen hero hidden high hill hint hip hire history hobby hockey hold hole holiday hollow home honey hood hope horn horror horse hospital host hotel hour hover hub huge human humble humor hundred hungry hunt hurdle hurry hurt husband hybrid ice icon idea identify idle ignore ill illegal illness image imitate immense immune impact impose improve impulse inch include income increase index indicate indoor industry infant inflict inform inhale inherit initial inject injury inmate inner innocent input inquiry insane insect inside inspire install intact interest into invest invite involve iron island isolate issue item ivory jacket jaguar jar jazz jealous jeans jelly jewel job join joke journey joy judge juice jump jungle junior junk just kangaroo keen keep ketchup key kick kid kidney kind kingdom kiss kit kitchen kite kitten kiwi knee knife knock know lab label labor ladder lady lake lamp language laptop large later latin laugh laundry lava law lawn lawsuit layer lazy leader leaf learn leave lecture left leg legal legend leisure lemon lend length lens leopard lesson letter level liar liberty library license life lift light like limb limit link lion liquid list little live lizard load loan lobster local lock logic lonely long loop lottery loud lounge love loyal lucky luggage lumber lunar lunch luxury lyrics machine mad magic magnet maid mail main major make mammal man manage mandate mango mansion manual maple marble march margin marine market marriage mask mass master match material math matrix matter maximum maze meadow mean measure meat mechanic medal media melody melt member memory mention menu mercy merge merit merry mesh message metal method middle midnight milk million mimic mind minimum minor minute miracle mirror misery miss mistake mix mixed mixture mobile model modify mom moment monitor monkey monster month moon moral more morning mosquito mother motion motor mountain mouse move movie much muffin mule multiply muscle museum mushroom music must mutual myself mystery myth naive name napkin narrow nasty nation nature near neck need negative neglect neither nephew nerve nest net network neutral never news next nice night noble noise nominee noodle normal north nose notable note nothing notice novel now nuclear number nurse nut oak obey object oblige obscure observe obtain obvious occur ocean october odor off offer office often oil okay old olive olympic omit once one onion online only open opera opinion oppose option orange orbit orchard order ordinary organ orient original orphan ostrich other outdoor outer output outside oval oven over own owner oxygen oyster ozone pact paddle page pair palace palm panda panel panic panther paper parade parent park parrot party pass patch path patient patrol pattern pause pave payment peace peanut pear peasant pelican pen penalty pencil people pepper perfect permit person pet phone photo phrase physical piano picnic picture piece pig pigeon pill pilot pink pioneer pipe pistol pitch pizza place planet plastic plate play please pledge pluck plug plunge poem poet point polar pole police pond pony pool popular portion position possible post potato pottery poverty powder power practice praise predict prefer prepare present pretty prevent price pride primary print priority prison private prize problem process produce profit program project promote proof property prosper protect proud provide public pudding pull pulp pulse pumpkin punch pupil puppy purchase purity purpose purse push put puzzle pyramid quality quantum quarter question quick quit quiz quote rabbit raccoon race rack radar radio rail rain raise rally ramp ranch random range rapid rare rate rather raven raw razor ready real reason rebel rebuild recall receive recipe record recycle reduce reflect reform refuse region regret regular reject relax release relief rely remain remember remind remove render renew rent reopen repair repeat replace report require rescue resemble resist resource response result retire retreat return reunion reveal review reward rhythm rib ribbon rice rich ride ridge rifle right rigid ring riot ripple risk ritual rival river road roast robot robust rocket romance roof rookie room rose rotate rough round route royal rubber rude rug rule run runway rural sad saddle sadness safe sail salad salmon salon salt salute same sample sand satisfy satoshi sauce sausage save say scale scan scare scatter scene scheme school science scissors scorpion scout scrap screen script scrub sea search season seat second secret section security seed seek segment select sell seminar senior sense sentence series service session settle setup seven shadow shaft shallow share shed shell sheriff shield shift shine ship shiver shock shoe shoot shop short shoulder shove shrimp shrug shuffle shy sibling sick side siege sight sign silent silk silly silver similar simple since sing siren sister situate six size skate sketch ski skill skin skirt skull slab slam sleep slender slice slide slight slim slogan slot slow slush small smart smile smoke smooth snack snake snap sniff snow soap soccer social sock soda soft solar soldier solid solution solve someone song soon sorry sort soul sound soup source south space spare spatial spawn speak special speed spell spend sphere spice spider spike spin spirit split spoil sponsor spoon sport spot spray spread spring spy square squeeze squirrel stable stadium staff stage stairs stamp stand start state stay steak steel stem step stereo stick still sting stock stomach stone stool story stove strategy street strike strong struggle student stuff stumble style subject submit subway success such sudden suffer sugar suggest suit summer sun sunny sunset super supply supreme sure surface surge surprise surround survey suspect sustain swallow swamp swap swarm swear sweet swift swim swing switch sword symbol symptom syrup system table tackle tag tail talent talk tank tape target task taste tattoo taxi teach team tell ten tenant tennis tent term test text thank that theme then theory there they thing this thought three thrive throw thumb thunder ticket tide tiger tilt timber time tiny tip tired tissue title toast tobacco today toddler toe together toilet token tomato tomorrow tone tongue tonight tool tooth top topic topple torch tornado tortoise toss total tourist toward tower town toy track trade traffic tragic train transfer trap trash travel tray treat tree trend trial tribe trick trigger trim trip trophy trouble truck true truly trumpet trust truth try tube tuition tumble tuna tunnel turkey turn turtle twelve twenty twice twin twist two type typical ugly umbrella unable unaware uncle uncover under undo unfair unfold unhappy uniform unique unit universe unknown unlock until unusual unveil update upgrade uphold upon upper upset urban urge usage use used useful useless usual utility vacant vacuum vague valid valley valve van vanish vapor various vast vault vehicle velvet vendor venture venue verb verify version very vessel veteran viable vibrant vicious victory video view village vintage violin virtual virus visa visit visual vital vivid vocal voice void volcano volume vote voyage wage wagon wait walk wall walnut want warfare warm warrior wash wasp waste water wave way wealth weapon wear weasel weather web wedding weekend weird welcome west wet whale what wheat wheel when where whip whisper wide width wife wild will win window wine wing wink winner winter wire wisdom wise wish witness wolf woman wonder wood wool word work world worry worth wrap wreck wrestle wrist write wrong yard year yellow you young youth zebra zero zone zoo'.split(' ');
  var subtle = root.crypto.subtle;

  // ---- secp256k1 (Jacobian coordinates), private-key side only for this one address
  var P = 2n ** 256n - 2n ** 32n - 977n, N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
  var G = [0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n, 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n];
  function mod(a, m) { m = m || P; return ((a % m) + m) % m; }
  function pow(b, e) { var r = 1n; b = mod(b); while (e > 0n) { if (e & 1n) r = r * b % P; b = b * b % P; e >>= 1n; } return r; }
  function inv(a) { return pow(a, P - 2n); }
  function jDouble(p) { var x = p[0], y = p[1], z = p[2]; if (y === 0n || z === 0n) return [0n, 1n, 0n];
    var s = 4n * x * y * y % P, m = 3n * x * x % P, x3 = mod(m * m - 2n * s), y3 = mod(m * (s - x3) - 8n * y * y % P * y * y); return [x3, y3, 2n * y * z % P]; }
  function jAdd(p, q) { if (p[2] === 0n) return q; if (q[2] === 0n) return p;
    var z1s = p[2] * p[2] % P, z2s = q[2] * q[2] % P, u1 = p[0] * z2s % P, u2 = q[0] * z1s % P, s1 = p[1] * z2s % P * q[2] % P, s2 = q[1] * z1s % P * p[2] % P;
    if (u1 === u2) return s1 === s2 ? jDouble(p) : [0n, 1n, 0n];
    var h = mod(u2 - u1), r = mod(s2 - s1), h2 = h * h % P, h3 = h2 * h % P, x3 = mod(r * r - h3 - 2n * u1 * h2), y3 = mod(r * (u1 * h2 - x3) - s1 * h3);
    return [x3, y3, h * p[2] % P * q[2] % P]; }
  function mulG(k) { var r = [0n, 1n, 0n], a = [G[0], G[1], 1n]; while (k > 0n) { if (k & 1n) r = jAdd(r, a); a = jDouble(a); k >>= 1n; }
    var zi = inv(r[2]), zi2 = zi * zi % P; return [r[0] * zi2 % P, r[1] * zi2 % P * zi % P]; }

  // ---- bytes
  function hex(b) { var s = ''; for (var i = 0; i < b.length; i++) s += (b[i] < 16 ? '0' : '') + b[i].toString(16); return s; }
  function big(b) { return BigInt('0x' + (hex(b) || '0')); }
  function bytes32(n) { var h = n.toString(16).padStart(64, '0'), o = new Uint8Array(32); for (var i = 0; i < 32; i++) o[i] = parseInt(h.substr(i * 2, 2), 16); return o; }
  function cat() { var n = 0, i; for (i = 0; i < arguments.length; i++) n += arguments[i].length; var o = new Uint8Array(n), p = 0;
    for (i = 0; i < arguments.length; i++) { o.set(arguments[i], p); p += arguments[i].length; } return o; }
  function u32(i) { return new Uint8Array([i >>> 24 & 255, i >>> 16 & 255, i >>> 8 & 255, i & 255]); }
  var enc = new TextEncoder();
  function hmac512(key, data) { return subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-512' }, false, ['sign'])
    .then(function (k) { return subtle.sign('HMAC', k, data); }).then(function (b) { return new Uint8Array(b); }); }

  // ---- Keccak-256 (Ethereum's, not NIST SHA3)
  var RC = [0x1n, 0x8082n, 0x800000000000808an, 0x8000000080008000n, 0x808bn, 0x80000001n, 0x8000000080008081n, 0x8000000000008009n, 0x8an, 0x88n,
    0x80008009n, 0x8000000an, 0x8000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n, 0x8000000000008002n, 0x8000000000000080n,
    0x800an, 0x800000008000000an, 0x8000000080008081n, 0x8000000000008080n, 0x80000001n, 0x8000000080008008n];
  var ROT = [0, 1, 62, 28, 27, 36, 44, 6, 55, 20, 3, 10, 43, 25, 39, 41, 45, 15, 21, 8, 18, 2, 61, 56, 14], M64 = (1n << 64n) - 1n;
  function rotl(x, n) { return n === 0 ? x : ((x << BigInt(n)) | (x >> BigInt(64 - n))) & M64; }
  function keccak256(msg) {
    var rate = 136, padLen = rate - (msg.length % rate), p = new Uint8Array(msg.length + padLen); p.set(msg); p[msg.length] ^= 1; p[p.length - 1] ^= 0x80;
    var s = new Array(25).fill(0n), dv = new DataView(p.buffer), o, i, r, x, y;
    for (o = 0; o < p.length; o += rate) {
      for (i = 0; i < rate / 8; i++) s[i] ^= dv.getBigUint64(o + i * 8, true);
      for (r = 0; r < 24; r++) {
        var c = [0, 1, 2, 3, 4].map(function (x) { return s[x] ^ s[x + 5] ^ s[x + 10] ^ s[x + 15] ^ s[x + 20]; });
        for (x = 0; x < 5; x++) { var d = c[(x + 4) % 5] ^ rotl(c[(x + 1) % 5], 1); for (y = 0; y < 25; y += 5) s[x + y] ^= d; }
        var b = new Array(25);
        for (x = 0; x < 5; x++) for (y = 0; y < 5; y++) b[y + 5 * ((2 * x + 3 * y) % 5)] = rotl(s[x + 5 * y], ROT[x + 5 * y]);
        for (x = 0; x < 5; x++) for (y = 0; y < 5; y++) s[x + 5 * y] = b[x + 5 * y] ^ (~b[(x + 1) % 5 + 5 * y] & M64 & b[(x + 2) % 5 + 5 * y]);
        s[0] ^= RC[r];
      }
    }
    var out = new Uint8Array(32), odv = new DataView(out.buffer); for (i = 0; i < 4; i++) odv.setBigUint64(i * 8, s[i], true); return out;
  }
  function checksum(addrHex) { var h = hex(keccak256(enc.encode(addrHex))), o = '0x';
    for (var i = 0; i < 40; i++) o += parseInt(h[i], 16) >= 8 ? addrHex[i].toUpperCase() : addrHex[i]; return o; }

  // ---- BIP39
  function sha256(b) { return subtle.digest('SHA-256', b).then(function (x) { return new Uint8Array(x); }); }
  function entropyToWords(ent) {
    return sha256(ent).then(function (h) {
      var bits = ''; for (var i = 0; i < ent.length; i++) bits += ent[i].toString(2).padStart(8, '0');
      bits += h[0].toString(2).padStart(8, '0').slice(0, ent.length / 4);
      var out = []; for (var j = 0; j < bits.length; j += 11) out.push(WORDS[parseInt(bits.slice(j, j + 11), 2)]); return out;
    });
  }
  function wordsOk(words) {   // right words, right checksum
    if (!Array.isArray(words) || [12, 15, 18, 21, 24].indexOf(words.length) < 0) return Promise.resolve(false);
    var bits = ''; for (var i = 0; i < words.length; i++) { var n = WORDS.indexOf(words[i]); if (n < 0) return Promise.resolve(false); bits += n.toString(2).padStart(11, '0'); }
    var cs = bits.length / 33, eb = bits.slice(0, bits.length - cs), ent = new Uint8Array(eb.length / 8);
    for (var k = 0; k < ent.length; k++) ent[k] = parseInt(eb.slice(k * 8, k * 8 + 8), 2);
    return sha256(ent).then(function (h) { return h[0].toString(2).padStart(8, '0').slice(0, cs) === bits.slice(-cs); });
  }
  function seedOf(words) {
    return subtle.importKey('raw', enc.encode(words.join(' ').normalize('NFKD')), 'PBKDF2', false, ['deriveBits'])
      .then(function (k) { return subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-512', salt: enc.encode('mnemonic'), iterations: 2048 }, k, 512); })
      .then(function (b) { return new Uint8Array(b); });
  }

  // ---- BIP32 private derivation down m/44'/60'/0'/0/i
  function compressed(k) { var pt = mulG(k); return cat(new Uint8Array([pt[1] & 1n ? 3 : 2]), bytes32(pt[0])); }
  function child(node, i) {
    var data = i >= 0x80000000 ? cat(new Uint8Array([0]), bytes32(node.k), u32(i)) : cat(compressed(node.k), u32(i));
    return hmac512(node.c, data).then(function (I) { var il = big(I.subarray(0, 32)); if (il >= N) throw new Error('invalid child key');
      var k = mod(il + node.k, N); if (k === 0n) throw new Error('invalid child key'); return { k: k, c: I.slice(32) }; });
  }
  function evmAddress(words, index) {
    return seedOf(words).then(function (seed) { return hmac512(enc.encode('Bitcoin seed'), seed).then(function (I) { seed.fill(0); return { k: big(I.subarray(0, 32)), c: I.slice(32) }; }); })
      .then(function (m) { var H = 0x80000000, path = [44 + H, 60 + H, 0 + H, 0, index || 0], p = Promise.resolve(m);
        path.forEach(function (i) { p = p.then(function (n) { return child(n, i); }); }); return p; })
      .then(function (n) { var pt = mulG(n.k); n.k = 0n; n.c.fill(0);
        return checksum(hex(keccak256(cat(bytes32(pt[0]), bytes32(pt[1])))).slice(-40)); });
  }

  // ---- Bitcoin family (native SegWit, BIP84): account PUBLIC key (zpub/vpub) + first address, like Trust Wallet
  function ripemd160(msg) {
    var K1 = [0, 0x5a827999, 0x6ed9eba1, 0x8f1bbcdc, 0xa953fd4e], K2 = [0x50a28be6, 0x5c4dd124, 0x6d703ef3, 0x7a6d76e9, 0];
    var R1 = [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,7,4,13,1,10,6,15,3,12,0,9,5,2,14,11,8,3,10,14,4,9,15,8,1,2,7,0,6,13,11,5,12,1,9,11,10,0,8,12,4,13,3,7,15,14,5,6,2,4,0,5,9,7,12,2,10,14,1,3,8,11,6,15,13];
    var R2 = [5,14,7,0,9,2,11,4,13,6,15,8,1,10,3,12,6,11,3,7,0,13,5,10,14,15,8,12,4,9,1,2,15,5,1,3,7,14,6,9,11,8,12,2,10,0,4,13,8,6,4,1,3,11,15,0,5,12,2,13,9,7,10,14,12,15,10,4,1,5,8,7,6,2,13,14,0,3,9,11];
    var S1 = [11,14,15,12,5,8,7,9,11,13,14,15,6,7,9,8,7,6,8,13,11,9,7,15,7,12,15,9,11,7,13,12,11,13,6,7,14,9,13,15,14,8,13,6,5,12,7,5,11,12,14,15,14,15,9,8,9,14,5,6,8,6,5,12,9,15,5,11,6,8,13,12,5,12,13,14,11,8,5,6];
    var S2 = [8,9,9,11,13,15,15,5,7,7,8,11,14,14,12,6,9,13,15,7,12,8,9,11,7,7,12,7,6,15,13,11,9,7,15,11,8,6,6,14,12,13,5,14,13,13,7,5,15,5,8,11,14,14,6,14,6,9,12,9,12,5,15,8,8,5,12,9,12,5,14,6,8,13,6,5,15,13,11,11];
    function f(j, x, y, z) { return j < 16 ? x ^ y ^ z : j < 32 ? (x & y) | (~x & z) : j < 48 ? (x | ~y) ^ z : j < 64 ? (x & z) | (y & ~z) : x ^ (y | ~z); }
    function rol(x, n) { return (x << n) | (x >>> (32 - n)); }
    var ml = msg.length, padded = new Uint8Array(((ml + 8) >> 6 << 6) + 64); padded.set(msg); padded[ml] = 0x80;
    var dv = new DataView(padded.buffer); dv.setUint32(padded.length - 8, (ml * 8) >>> 0, true); dv.setUint32(padded.length - 4, Math.floor(ml / 0x20000000), true);
    var h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0];
    for (var o = 0; o < padded.length; o += 64) {
      var X = []; for (var i = 0; i < 16; i++) X.push(dv.getUint32(o + i * 4, true));
      var a1 = h[0], b1 = h[1], c1 = h[2], d1 = h[3], e1 = h[4], a2 = a1, b2 = b1, c2 = c1, d2 = d1, e2 = e1, t;
      for (var j = 0; j < 80; j++) {
        t = (rol((a1 + f(j, b1, c1, d1) + X[R1[j]] + K1[j >> 4]) | 0, S1[j]) + e1) | 0; a1 = e1; e1 = d1; d1 = rol(c1, 10); c1 = b1; b1 = t;
        t = (rol((a2 + f(79 - j, b2, c2, d2) + X[R2[j]] + K2[j >> 4]) | 0, S2[j]) + e2) | 0; a2 = e2; e2 = d2; d2 = rol(c2, 10); c2 = b2; b2 = t;
      }
      t = (h[1] + c1 + d2) | 0; h[1] = (h[2] + d1 + e2) | 0; h[2] = (h[3] + e1 + a2) | 0; h[3] = (h[4] + a1 + b2) | 0; h[4] = (h[0] + b1 + c2) | 0; h[0] = t;
    }
    var out = new Uint8Array(20), odv = new DataView(out.buffer); for (var k = 0; k < 5; k++) odv.setUint32(k * 4, h[k], true); return out;
  }
  function hash160(b) { return sha256(b).then(ripemd160); }
  var B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  function b58check(payload, alpha) {
    var A = alpha || B58;
    return sha256(payload).then(sha256).then(function (c) {
      var b = cat(payload, c.subarray(0, 4)), n = big(b), s = ''; while (n > 0n) { s = A[Number(n % 58n)] + s; n /= 58n; }
      for (var i = 0; i < b.length && b[i] === 0; i++) s = A[0] + s; return s;
    });
  }
  var CS = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
  function bech32(hrp, prog) {   // SegWit version 0 address
    var data = [0], acc = 0, bits = 0, i, j;
    for (i = 0; i < prog.length; i++) { acc = (acc << 8) | prog[i]; bits += 8; while (bits >= 5) { bits -= 5; data.push((acc >> bits) & 31); } }
    if (bits) data.push((acc << (5 - bits)) & 31);
    var G5 = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
    function polymod(v) { var c = 1; for (var x = 0; x < v.length; x++) { var top = c >>> 25; c = ((c & 0x1ffffff) << 5) ^ v[x]; for (var y = 0; y < 5; y++) if ((top >>> y) & 1) c ^= G5[y]; } return c >>> 0; }
    var hx = []; for (i = 0; i < hrp.length; i++) hx.push(hrp.charCodeAt(i) >> 5); hx.push(0); for (i = 0; i < hrp.length; i++) hx.push(hrp.charCodeAt(i) & 31);
    var pm = polymod(hx.concat(data, [0, 0, 0, 0, 0, 0])) ^ 1, out = hrp + '1';
    for (i = 0; i < data.length; i++) out += CS[data[i]]; for (j = 0; j < 6; j++) out += CS[(pm >>> (5 * (5 - j))) & 31]; return out;
  }
  var BTCLIKE = { btc: { coin: 0, hrp: 'bc' }, ltc: { coin: 2, hrp: 'ltc' } }, BTCLIKE_TEST = { btc: { coin: 1, hrp: 'tb' }, ltc: { coin: 1, hrp: 'tltc' } };
  function master(words) { return seedOf(words).then(function (seed) { return hmac512(enc.encode('Bitcoin seed'), seed).then(function (I) { seed.fill(0); return { k: big(I.subarray(0, 32)), c: I.slice(32) }; }); }); }
  function walk(node, path) { var p = Promise.resolve(node); path.forEach(function (i) { p = p.then(function (n) { return child(n, i); }); }); return p; }
  /** { account_key: 'zpub…' (or 'vpub…' on test networks), first: 'bc1…' } for chain 'btc' or 'ltc' */
  function segwitAccount(words, chain, testnet) {
    var c = (testnet ? BTCLIKE_TEST : BTCLIKE)[chain], H = 0x80000000; if (!c) return Promise.reject(new Error('unknown chain'));
    return master(words).then(function (m) { return walk(m, [84 + H, c.coin + H]); }).then(function (parent) {
      var ppub = compressed(parent.k);
      return child(parent, 0 + H).then(function (acct) {
        var pub = compressed(acct.k);
        return Promise.all([hash160(ppub), walk(acct, [0, 0])]).then(function (r) {
          var fp = r[0].subarray(0, 4), first = r[1], ver = testnet ? [0x04, 0x5f, 0x1c, 0xf6] : [0x04, 0xb2, 0x47, 0x46];
          var payload = cat(new Uint8Array(ver), new Uint8Array([3]), fp, u32(0 + H), acct.c, pub);
          return Promise.all([b58check(payload), hash160(compressed(first.k))]).then(function (x) {
            parent.k = acct.k = first.k = 0n; parent.c.fill(0); acct.c.fill(0); first.c.fill(0);
            return { account_key: x[0], first: bech32(c.hrp, x[1]) };
          });
        });
      });
    });
  }
  // ---- Cardano (CIP-1852, Icarus master key from the words' entropy, like Trust Wallet / Yoroi / Eternl): account PUBLIC key
  var EP = 2n ** 255n - 19n, ED = mod(-121665n * modInvE(121666n), EP);
  function modE(a) { return ((a % EP) + EP) % EP; }
  function modInvE(a) { var r = 1n, b = ((a % (2n ** 255n - 19n)) + (2n ** 255n - 19n)) % (2n ** 255n - 19n), e = 2n ** 255n - 21n, m = 2n ** 255n - 19n; while (e > 0n) { if (e & 1n) r = r * b % m; b = b * b % m; e >>= 1n; } return r; }
  var EBy = modE(4n * modInvE(5n));
  function edX(y) {   // recover x (even) from y
    var u = modE(y * y - 1n), v = modE(ED * y * y + 1n), x2 = modE(u * modInvE(v)), x = 1n, b = x2, e = (EP + 3n) / 8n;
    while (e > 0n) { if (e & 1n) x = x * b % EP; b = b * b % EP; e >>= 1n; }
    if (modE(x * x - x2) !== 0n) { var I = 1n, bb = 2n, ee = (EP - 1n) / 4n; while (ee > 0n) { if (ee & 1n) I = I * bb % EP; bb = bb * bb % EP; ee >>= 1n; } x = x * I % EP; }
    return x & 1n ? EP - x : x;
  }
  var EB = [edX(EBy), EBy, 1n, modE(edX(EBy) * EBy)];
  function edAdd(P1, Q) {
    var A = modE((P1[1] - P1[0]) * (Q[1] - Q[0])), B = modE((P1[1] + P1[0]) * (Q[1] + Q[0])), C = modE(2n * ED * P1[3] % EP * Q[3]), D = modE(2n * P1[2] * Q[2]);
    var E = B - A, F = D - C, G2 = D + C, H = B + A; return [modE(E * F), modE(G2 * H), modE(F * G2), modE(E * H)];
  }
  function edMul(k) { var r = [0n, 1n, 1n, 0n], a = EB; while (k > 0n) { if (k & 1n) r = edAdd(r, a); a = edAdd(a, a); k >>= 1n; }
    var zi = modInvE(r[2]), x = modE(r[0] * zi), y = modE(r[1] * zi), out = new Uint8Array(32), t = y;
    for (var i = 0; i < 32; i++) { out[i] = Number(t & 255n); t >>= 8n; } if (x & 1n) out[31] |= 0x80; return out; }
  function le(b) { var n = 0n; for (var i = b.length - 1; i >= 0; i--) n = (n << 8n) | BigInt(b[i]); return n; }
  function toLe(n, len) { var o = new Uint8Array(len); for (var i = 0; i < len; i++) { o[i] = Number(n & 255n); n >>= 8n; } return o; }
  function u32le(i) { return new Uint8Array([i & 255, i >>> 8 & 255, i >>> 16 & 255, i >>> 24 & 255]); }
  function entropyOf(words) {
    var bits = ''; for (var i = 0; i < words.length; i++) bits += WORDS.indexOf(words[i]).toString(2).padStart(11, '0');
    var eb = bits.slice(0, bits.length - bits.length / 33), ent = new Uint8Array(eb.length / 8);
    for (var k = 0; k < ent.length; k++) ent[k] = parseInt(eb.slice(k * 8, k * 8 + 8), 2); return ent;
  }
  function icarusMaster(words) {
    var ent = entropyOf(words);
    return subtle.importKey('raw', new Uint8Array(0), 'PBKDF2', false, ['deriveBits'])
      .then(function (k) { return subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-512', salt: ent, iterations: 4096 }, k, 768); })
      .then(function (b) { ent.fill(0); var x = new Uint8Array(b), kL = x.slice(0, 32); kL[0] &= 248; kL[31] &= 31; kL[31] |= 64;
        var n = { kL: kL, kR: x.slice(32, 64), c: x.slice(64, 96) }; x.fill(0); return n; });
  }
  function adaChildHard(n, i) {   // BIP32-Ed25519 hardened child (V2, as Trust Wallet / trezor-crypto)
    var body = cat(n.kL, n.kR, u32le(i));
    return Promise.all([hmac512(n.c, cat(new Uint8Array([0]), body)), hmac512(n.c, cat(new Uint8Array([1]), body))]).then(function (r) {
      var Z = r[0], kL = toLe(le(Z.subarray(0, 28)) * 8n + le(n.kL), 32), kR = toLe((le(Z.subarray(32, 64)) + le(n.kR)) % (2n ** 256n), 32);
      body.fill(0); Z.fill(0); return { kL: kL, kR: kR, c: r[1].slice(32) };
    });
  }
  /** Cardano account public key (32-byte key + 32-byte chain code) as 128 hex characters, path m/1852'/1815'/0' */
  function cardanoAccount(words) {
    var H = 0x80000000;
    return icarusMaster(words).then(function (m) { return adaChildHard(m, 1852 + H); }).then(function (n) { return adaChildHard(n, 1815 + H); })
      .then(function (n) { return adaChildHard(n, 0 + H); }).then(function (a) { var pub = edMul(le(a.kL)), out = hex(pub) + hex(a.c); a.kL.fill(0); a.kR.fill(0); return out; });
  }

  // first Cardano receive address straight from the words (to compare with Trust Wallet without asking the server)
  function blake2b(input, outLen) {
    var M = (1n << 64n) - 1n, IV = [0x6a09e667f3bcc908n, 0xbb67ae8584caa73bn, 0x3c6ef372fe94f82bn, 0xa54ff53a5f1d36f1n, 0x510e527fade682d1n, 0x9b05688c2b3e6c1fn, 0x1f83d9abfb41bd6bn, 0x5be0cd19137e2179n];
    var SG = [[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15],[14,10,4,8,9,15,13,6,1,12,0,2,11,7,5,3],[11,8,12,0,5,2,15,13,10,14,3,6,7,1,9,4],[7,9,3,1,13,12,11,14,2,6,5,10,4,0,15,8],[9,0,5,7,2,4,10,15,14,1,11,12,6,8,3,13],[2,12,6,10,0,11,8,3,4,13,7,5,15,14,1,9],[12,5,1,15,14,13,4,10,0,7,6,3,9,2,8,11],[13,11,7,14,12,1,3,9,5,0,15,4,8,6,2,10],[6,15,14,9,11,3,0,8,12,2,13,7,1,4,10,5],[10,2,8,4,7,6,1,5,15,11,9,14,3,12,13,0]];
    var rotr = function (x, n) { return ((x >> BigInt(n)) | (x << BigInt(64 - n))) & M; };
    var h = IV.slice(); h[0] ^= 0x01010000n ^ BigInt(outLen);
    var blocks = Math.max(1, Math.ceil(input.length / 128)), buf = new Uint8Array(blocks * 128); buf.set(input); var dv = new DataView(buf.buffer);
    for (var b = 0; b < blocks; b++) {
      var m = []; for (var i = 0; i < 16; i++) m.push(dv.getBigUint64(b * 128 + i * 8, true));
      var v = h.concat(IV), last = b === blocks - 1, t = BigInt(last ? input.length : (b + 1) * 128);
      v[12] ^= t; if (last) v[14] ^= M;
      var G = function (a, bb, c, d, x, y) { v[a] = (v[a] + v[bb] + x) & M; v[d] = rotr(v[d] ^ v[a], 32); v[c] = (v[c] + v[d]) & M; v[bb] = rotr(v[bb] ^ v[c], 24);
        v[a] = (v[a] + v[bb] + y) & M; v[d] = rotr(v[d] ^ v[a], 16); v[c] = (v[c] + v[d]) & M; v[bb] = rotr(v[bb] ^ v[c], 63); };
      for (var r = 0; r < 12; r++) { var s2 = SG[r % 10];
        G(0, 4, 8, 12, m[s2[0]], m[s2[1]]); G(1, 5, 9, 13, m[s2[2]], m[s2[3]]); G(2, 6, 10, 14, m[s2[4]], m[s2[5]]); G(3, 7, 11, 15, m[s2[6]], m[s2[7]]);
        G(0, 5, 10, 15, m[s2[8]], m[s2[9]]); G(1, 6, 11, 12, m[s2[10]], m[s2[11]]); G(2, 7, 8, 13, m[s2[12]], m[s2[13]]); G(3, 4, 9, 14, m[s2[14]], m[s2[15]]); }
      for (i = 0; i < 8; i++) h[i] ^= v[i] ^ v[i + 8];
    }
    var out = new Uint8Array(64), odv = new DataView(out.buffer); for (i = 0; i < 8; i++) odv.setBigUint64(i * 8, h[i], true); return out.slice(0, outLen);
  }
  function bech32Long(hrp, bytes) {   // plain bech32, no length limit (Cardano addresses are long)
    var data = [], acc = 0, bits = 0, i, j;
    for (i = 0; i < bytes.length; i++) { acc = (acc << 8) | bytes[i]; bits += 8; while (bits >= 5) { bits -= 5; data.push((acc >> bits) & 31); } acc &= (1 << bits) - 1; }
    if (bits) data.push((acc << (5 - bits)) & 31);
    var G5 = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
    var polymod = function (v) { var c = 1; for (var x = 0; x < v.length; x++) { var top = c >>> 25; c = ((c & 0x1ffffff) << 5) ^ v[x]; for (var y = 0; y < 5; y++) if ((top >>> y) & 1) c ^= G5[y]; } return c >>> 0; };
    var hx = []; for (i = 0; i < hrp.length; i++) hx.push(hrp.charCodeAt(i) >> 5); hx.push(0); for (i = 0; i < hrp.length; i++) hx.push(hrp.charCodeAt(i) & 31);
    var pm = polymod(hx.concat(data, [0, 0, 0, 0, 0, 0])) ^ 1, out = hrp + '1';
    for (i = 0; i < data.length; i++) out += CS[data[i]]; for (j = 0; j < 6; j++) out += CS[(pm >>> (5 * (5 - j))) & 31]; return out;
  }
  function adaChildSoft(n, i) {   // BIP32-Ed25519 normal child, private side (V2)
    var A = edMul(le(n.kL)), body = cat(A, u32le(i));
    return Promise.all([hmac512(n.c, cat(new Uint8Array([2]), body)), hmac512(n.c, cat(new Uint8Array([3]), body))]).then(function (r) {
      var Z = r[0]; return { kL: toLe(le(Z.subarray(0, 28)) * 8n + le(n.kL), 32), kR: toLe((le(Z.subarray(32, 64)) + le(n.kR)) % (2n ** 256n), 32), c: r[1].slice(32) };
    });
  }
  function cardanoFirst(words, testnet) {
    var H = 0x80000000;
    return icarusMaster(words).then(function (m) { return adaChildHard(m, 1852 + H); }).then(function (n) { return adaChildHard(n, 1815 + H); }).then(function (n) { return adaChildHard(n, 0 + H); })
      .then(function (acct) { return Promise.all([adaChildSoft(acct, 0).then(function (x) { return adaChildSoft(x, 0); }), adaChildSoft(acct, 2).then(function (x) { return adaChildSoft(x, 0); })]); })
      .then(function (r) { var pay = blake2b(edMul(le(r[0].kL)), 28), stake = blake2b(edMul(le(r[1].kL)), 28); r.forEach(function (x) { x.kL.fill(0); x.kR.fill(0); });
        return bech32Long(testnet ? 'addr_test' : 'addr', cat(new Uint8Array([testnet ? 0x00 : 0x01]), pay, stake)); });
  }

  // ---- TRON (Trust Wallet: m/44'/195'/0'/0/0): 0x41 + last 20 bytes of keccak(public key), Base58Check
  function tronFromKey(k) { var pt = mulG(k); return b58check(cat(new Uint8Array([0x41]), keccak256(cat(bytes32(pt[0]), bytes32(pt[1]))).slice(-20))); }
  function tronAddress(words) {
    var H = 0x80000000;
    return master(words).then(function (m) { return walk(m, [44 + H, 195 + H, 0 + H, 0, 0]); }).then(function (n) { var k = n.k; n.k = 0n; n.c.fill(0); return tronFromKey(k); });
  }

  // ---- Dogecoin (BIP44 m/44'/3'/0', legacy D… addresses, "dgub" account key, like Trust Wallet)
  function dogeAccount(words) {
    var H = 0x80000000;
    return master(words).then(function (m) { return walk(m, [44 + H, 3 + H]); }).then(function (parent) {
      var ppub = compressed(parent.k);
      return child(parent, 0 + H).then(function (acct) {
        var pub = compressed(acct.k);
        return Promise.all([hash160(ppub), walk(acct, [0, 0])]).then(function (r) {
          var payload = cat(new Uint8Array([0x02, 0xfa, 0xca, 0xfd]), new Uint8Array([3]), r[0].subarray(0, 4), u32(0 + H), acct.c, pub);
          return Promise.all([b58check(payload), hash160(compressed(r[1].k))]).then(function (x) {
            parent.k = acct.k = r[1].k = 0n; parent.c.fill(0); acct.c.fill(0); r[1].c.fill(0);
            return b58check(cat(new Uint8Array([0x1e]), x[1])).then(function (first) { return { account_key: x[0], first: first }; });
          });
        });
      });
    });
  }
  // ---- XRP (m/44'/144'/0'/0/0, classic r… address in XRP's own base58 alphabet, like Trust Wallet)
  var XRP58 = 'rpshnaf39wBUDNEGHJKLM4PQRST7VWXYZ2bcdeCg65jkm8oFqi1tuvAxyz';
  function xrpAddress(words) {
    var H = 0x80000000;
    return master(words).then(function (m) { return walk(m, [44 + H, 144 + H, 0 + H, 0, 0]); }).then(function (n) {
      var pub = compressed(n.k); n.k = 0n; n.c.fill(0);
      return hash160(pub).then(function (h) { return b58check(cat(new Uint8Array([0]), h), XRP58); });
    });
  }

  /** everything a new wallet hands to the server: only public keys and addresses */
  function publicParts(words, testnet) {
    return Promise.all([evmAddress(words, 0), segwitAccount(words, 'btc', testnet), segwitAccount(words, 'ltc', testnet), cardanoAccount(words), tronAddress(words), dogeAccount(words), xrpAddress(words)])
      .then(function (r) { return { evm: r[0], btc: r[1], ltc: r[2], cardano: r[3], trx: r[4], doge: r[5], xrp: r[6] }; });
  }

  root.PayWalletMaker = {
    /** a brand-new wallet: { words: [12], address: '0x…' } */
    newWallet: function (opts) {
      var ent = root.crypto.getRandomValues(new Uint8Array(16)), testnet = Boolean(opts && opts.testnet);
      return entropyToWords(ent).then(function (words) { ent.fill(0); return publicParts(words, testnet).then(function (pp) { return { words: words, address: pp.evm, btc: pp.btc, ltc: pp.ltc, cardano: pp.cardano, trx: pp.trx, doge: pp.doge, xrp: pp.xrp }; }); });
    },
    evmAddress: evmAddress, segwitAccount: segwitAccount, cardanoAccount: cardanoAccount, cardanoFirst: cardanoFirst, tronAddress: tronAddress, dogeAccount: dogeAccount, xrpAddress: xrpAddress, _tronFromKey: tronFromKey, publicParts: publicParts, _ripemd160: ripemd160, wordsOk: wordsOk, _entropyToWords: entropyToWords, isWord: function (w) { return WORDS.indexOf(w) >= 0; }, wordCount: WORDS.length
  };
})(typeof window !== 'undefined' ? window : globalThis);
