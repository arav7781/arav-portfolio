// The outlines of the letters of my name in Bricolage Grotesque at weight 800, the site's display font, so that they can
// have sides and throw a shadow, and snow can lie on them. x goes to the right from where the letter begins and y down
// from the line it stands on, both in thousandths of its size.

const PATHS: Record<string, string> = {
  A: "M14 0L238 -660L474 -660L698 0L522 0L364 -534L348 -534L190 0ZM147 -124L147 -232L589 -232L589 -124Z",
  r:
    "M62 0L62 -245L62 -528L194 -528L197 -349L217 -349Q224 -419 244 -460Q263 -502 300 -521Q336 -540 390 -540Q398 -540 408 -540Q418 -539 431 -537L425 -365" +
    "Q409 -373 390 -376Q372 -378 358 -378Q319 -378 290 -363Q262 -348 246 -317Q229 -286 224 -239L224 0Z",
  a:
    "M186 14Q142 14 108 -4Q74 -21 55 -54Q36 -88 36 -136Q36 -181 54 -210Q71 -240 104 -258Q138 -275 185 -286Q232 -298 292 -307Q321 -312 340 -316" +
    "Q360 -321 370 -331Q380 -341 380 -360Q380 -385 362 -403Q344 -421 304 -421Q276 -421 254 -411Q231 -401 215 -382Q199 -363 191 -336L49 -378Q62 -420 86 -451" +
    "Q109 -482 142 -502Q175 -523 218 -532Q260 -542 308 -542Q388 -542 438 -516Q489 -491 514 -438Q538 -384 538 -300L538 -219Q538 -183 540 -146" +
    "Q541 -110 544 -74Q546 -37 550 0L408 0Q404 -23 400 -56Q396 -88 394 -122L375 -122Q361 -84 334 -52Q308 -21 270 -4Q233 14 186 14ZM259 -100" +
    "Q277 -100 296 -106Q314 -113 331 -124Q348 -136 362 -153Q376 -170 383 -190L381 -269L403 -264Q384 -252 361 -245Q338 -238 314 -234Q291 -230 268 -226" +
    "Q246 -221 228 -214Q211 -207 201 -195Q191 -183 191 -162Q191 -134 210 -117Q229 -100 259 -100Z",
  v: "M181 0L8 -527L187 -527L287 -126L304 -126L406 -527L577 -527L403 0Z",
  S:
    "M331 14Q267 14 215 2Q163 -10 125 -34Q87 -59 65 -97Q43 -135 39 -185L180 -232Q183 -190 204 -162Q225 -134 260 -120Q296 -107 340 -107Q382 -107 410 -118" +
    "Q439 -128 454 -144Q468 -161 468 -180Q468 -202 449 -216Q430 -231 397 -242Q364 -252 320 -262Q270 -274 222 -288Q174 -302 135 -324Q96 -347 74 -382" +
    "Q51 -418 51 -472Q51 -533 82 -578Q113 -623 173 -648Q233 -674 321 -674Q408 -674 469 -649Q530 -624 563 -580Q596 -535 599 -476L455 -435Q455 -464 446 -486" +
    "Q436 -508 419 -522Q402 -537 377 -544Q352 -552 320 -552Q282 -552 256 -543Q229 -534 216 -520Q203 -505 203 -486Q203 -462 224 -446Q244 -431 280 -420" +
    "Q315 -410 358 -400Q401 -391 447 -378Q493 -364 533 -342Q573 -320 598 -282Q622 -245 622 -188Q622 -127 590 -82Q557 -36 492 -11Q427 14 331 14Z",
  x: "M11 0L185 -264L12 -528L197 -528L284 -334L303 -334L390 -528L575 -528L401 -264L576 0L392 0L303 -196L284 -196L197 0Z",
  e:
    "M313 14Q247 14 195 -4Q143 -21 106 -55Q70 -89 51 -139Q32 -189 32 -254Q32 -317 50 -370Q69 -423 104 -462Q138 -500 188 -521Q239 -542 302 -542" +
    "Q366 -542 414 -522Q463 -501 494 -461Q526 -421 541 -364Q556 -306 551 -232L138 -229L138 -313L459 -316L402 -277Q409 -327 396 -358Q383 -390 358 -404" +
    "Q333 -419 304 -419Q269 -419 242 -400Q216 -381 201 -345Q186 -309 186 -257Q186 -175 222 -138Q257 -101 312 -101Q339 -101 357 -108Q375 -116 386 -128" +
    "Q398 -139 404 -153Q411 -167 415 -180L555 -150Q547 -113 530 -83Q512 -53 482 -31Q453 -9 412 2Q370 14 313 14Z",
  n:
    "M62 0L62 -318L62 -528L192 -528L194 -373L214 -373Q227 -429 251 -467Q275 -505 312 -524Q349 -542 399 -542Q492 -542 540 -477Q589 -412 589 -270L589 0L427 0" +
    "L427 -252Q427 -334 404 -372Q380 -409 334 -409Q296 -409 272 -386Q247 -363 235 -325Q223 -287 223 -240L223 0Z",
}

/** A path of M, L, Q and Z as closed outlines of straight lines (x, y, x, y ...), with its curves in steps of `most`. */
function outlines(path: string, most: number) {
  const token = path.match(/[MLQZ]|-?[\d.]+/g) ?? []
  const out: number[][] = []
  let line: number[] = []
  let x = 0, y = 0
  let i = 0
  const next = () => Number(token[i++])
  const to = (u: number, v: number) => {
    line.push(u, v)
    x = u
    y = v
  }
  while (i < token.length) {
    const kind = token[i++]
    if (kind === "M") {
      x = next()
      y = next()
      line = [x, y]
    } else if (kind === "L") to(next(), next())
    else if (kind === "Q") {
      const a = next(), b = next(), u = next(), v = next()
      const n = Math.max(2, Math.ceil((Math.hypot(a - x, b - y) + Math.hypot(u - a, v - b)) / most))
      for (let k = 1; k <= n; k++) {
        const t = k / n, s = 1 - t
        line.push(s * s * x + 2 * s * t * a + t * t * u, s * s * y + 2 * s * t * b + t * t * v)
      }
      x = u
      y = v
    } else {
      to(line[0], line[1])
      out.push(line)
    }
  }
  return out
}

/** Which letters there are outlines of. */
export const drawn = (letter: string) => letter in PATHS

/** A letter's outlines, for a size, with (x, y) where it begins on the line that it stands on, stretched `tall` times upwards. */
export function outline(letter: string, size: number, x: number, y: number, tall = 1, most = 7) {
  return outlines(PATHS[letter], (most * 1000) / size).map((l) => l.map((v, i) => (i & 1 ? y + (v * size * tall) / 1000 : x + (v * size) / 1000)))
}
