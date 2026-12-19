# 人物の絵のプロンプト

画像生成AI（Gemini など）に貼って使う。どのシートも同じ絵柄の指定（Style）を入れて、主人公と NPC の絵柄をそろえる。
できた画像は `tools/art/raw/<シートの名前>.png` に置く（heroes.png、npcs.png、npcs2.png）。

## heroes（主人公 9 人、3×3）

```
Create ONE square image containing a 3x3 grid of 9 separate character portraits for a mobile RPG.

Style: modern Japanese mobile RPG character portrait, clean anime illustration, crisp dark outlines, cel shading with two tones, soft cool-blue rim light, muted realistic colors, urban low-fantasy mood: ordinary people in present-day Tokyo who were pulled into dungeons and fight with whatever they found. Every portrait must use exactly the same art style, line weight, lighting and framing, as if from one game.

Framing: bust shot from the chest up, head and shoulders centered in the cell, the face about 40% of the cell height, three-quarter view turned slightly to the left, eyes looking at the viewer. Same head size and same eye height in every cell.

Background: the whole image background is flat solid magenta #FF00FF, including clear gaps between the cells. Do not use magenta or pink anywhere on the characters. No cell backgrounds, no frames, no borders, no text, no numbers, no logos, no signatures.

Order, left to right, top to bottom:
1. Girl, about 17, short straight black bob, navy school blazer with a loosened ribbon, calm determined eyes, a small bandage on her cheek.
2. Young woman, about 20, long brown hair in a high ponytail, grey zip-up hoodie, sporty and bright, confident grin.
3. Woman, about 27, office worker, dark suit with the jacket open, low ponytail, thin rectangular glasses, tired but sharp expression.
4. Young woman, about 22, short choppy hair dyed teal, black leather jacket, silver ear piercings, cool and slightly bored look.
5. Young woman, about 19, long wavy chestnut hair, beige cardigan over a white blouse, gentle face but steady eyes.
6. Girl, about 18, very short boyish dark hair, green track jacket zipped up to the chin, energetic, scratch on her nose.
7. Boy, about 17, messy black hair, black high school gakuran uniform with the collar open, serious look.
8. Young man, about 23, delivery worker, dark blue cap and work jacket, friendly tired smile.
9. Man, about 32, office worker, white shirt with rolled-up sleeves and a loosened tie, light stubble, calm eyes.
```

## npcs（NPC 4 人、2×2）

```
Create ONE square image containing a 2x2 grid of 4 separate character portraits for a mobile RPG.

Style: modern Japanese mobile RPG character portrait, clean anime illustration, crisp dark outlines, cel shading with two tones, soft cool-blue rim light, muted realistic colors, urban low-fantasy mood set in present-day Tokyo where dungeons have appeared. Every portrait must use exactly the same art style, line weight, lighting and framing, as if from one game.

Framing: bust shot from the chest up, head and shoulders centered in the cell, the face about 40% of the cell height, three-quarter view with the face turned toward the left side of the image, eyes looking at the viewer. Same head size and same eye height in every cell.

Background: the whole image background is flat solid magenta #FF00FF, including clear gaps between the cells. Do not use magenta or pink anywhere on the characters. No cell backgrounds, no frames, no borders, no text, no numbers, no logos, no signatures.

Order, left to right, top to bottom:
1. Hayase: woman, about 28, government agent of the dungeon response office, neat dark navy suit, ID card on a lanyard, straight black shoulder-length hair, composed and serious.
2. Kuga: man, about 35, veteran dungeon explorer, worn brown leather jacket, reddish-brown hair, stubble, a scar over one eyebrow, relaxed half smile.
3. Miyauchi: man, about 60, owner of a shop that buys dungeon materials, grey hair, round glasses, olive green vest over a shirt, shrewd friendly smile.
4. The Voice: not a person. A floating ring of pale cyan light around a glowing geometric eye made of thin lines, mysterious and calm, centered like a portrait.
```

## npcs2（依頼主 4 人、2×2）

```
Create ONE square image containing a 2x2 grid of 4 separate character portraits for a mobile RPG.

Style: modern Japanese mobile RPG character portrait, clean anime illustration, crisp dark outlines, cel shading with two tones, soft cool-blue rim light, muted realistic colors, urban low-fantasy mood set in present-day Tokyo where dungeons have appeared. Every portrait must use exactly the same art style, line weight, lighting and framing, as if from one game.

Framing: bust shot from the chest up, head and shoulders centered in the cell, the face about 40% of the cell height, three-quarter view with the face turned toward the left side of the image, eyes looking at the viewer. Same head size and same eye height in every cell.

Background: the whole image background is flat solid magenta #FF00FF, including clear gaps between the cells. Do not use magenta or pink anywhere on the characters. No cell backgrounds, no frames, no borders, no text, no numbers, no logos, no signatures.

Order, left to right, top to bottom:
1. Kanamura: woman, about 30, blacksmith who forges weapons from dungeon materials, dark grey work apron over a black tank top, towel around her neck, short messy auburn hair, goggles pushed up on her head, soot on her cheek, cheerful grin.
2. Shinomiya: woman, about 34, captain of a special disaster response unit, dark tactical uniform with a unit patch, short neat black hair, sharp calm eyes, a faint smile, strong posture.
3. Hinata: girl, about 17, rookie dungeon explorer, orange windbreaker over a school sailor uniform, light brown hair in two short pigtails, big bright eyes, eager excited smile.
4. Onodera: woman, about 25, reporter for a dungeon news magazine, beige trench coat over a striped shirt, long dark hair in a loose side braid, small camera strap on her shoulder, curious friendly smile.
```

## npcs3（新しく出会う 4 人、2×2）

```
Create ONE square image containing a 2x2 grid of 4 separate character portraits for a mobile RPG.

Style: modern Japanese mobile RPG character portrait, clean anime illustration, crisp dark outlines, cel shading with two tones, soft cool-blue rim light, muted realistic colors, urban low-fantasy mood set in present-day Tokyo where dungeons have appeared. Every portrait must use exactly the same art style, line weight, lighting and framing, as if from one game. All characters are adult women and look attractive and charming.

Framing: bust shot from the chest up, head and shoulders centered in the cell, the face about 40% of the cell height, three-quarter view with the face turned toward the left side of the image, eyes looking at the viewer. Same head size and same eye height in every cell. Each character stays completely inside her own cell: hair, clothes and props never cross into a neighboring cell or touch another character.

Background: the whole image background is flat solid magenta #FF00FF, with wide empty magenta gaps between the cells. Do not use magenta or pink anywhere on the characters. No cell backgrounds, no frames, no borders, no text, no numbers, no logos, no signatures.

Order, left to right, top to bottom:
1. Haruno: woman, 20, cheerful dungeon live streamer, bright brown hair in a side ponytail, oversized mint green hoodie, a small action camera clipped to her chest, big energetic smile showing one snaggletooth.
2. Nanase: woman, 19, shop girl at a dungeon material buying shop, soft black bob hair, light blue head scarf, beige apron over a white blouse, big round eyes, slightly shy bright smile.
3. Himuro: woman, 23, top-ranked dungeon explorer, long straight silver hair, white and navy long combat coat with a high collar, sharp cold blue eyes, cool expressionless face with a hint of blush.
4. Kirishima: woman, 26, researcher at a dungeon research institute, black hair tied up loosely, white lab coat over a dark turtleneck, thin rimless glasses, sleepy calm half-closed eyes, faint smile.
```

## npcs4（新しく出会う 2 人、横に 2 つ）

```
Create ONE wide image (2:1) containing 2 separate character portraits side by side for a mobile RPG.

Style: modern Japanese mobile RPG character portrait, clean anime illustration, crisp dark outlines, cel shading with two tones, soft cool-blue rim light, muted realistic colors, urban low-fantasy mood set in present-day Tokyo where dungeons have appeared. Every portrait must use exactly the same art style, line weight, lighting and framing, as if from one game. All characters are adult women and look attractive and charming.

Framing: bust shot from the chest up, head and shoulders centered in the cell, the face about 40% of the cell height, three-quarter view with the face turned toward the left side of the image, eyes looking at the viewer. Same head size and same eye height in every cell. Each character stays completely inside her own cell: hair, clothes and props never cross into a neighboring cell or touch another character.

Background: the whole image background is flat solid magenta #FF00FF, with wide empty magenta gaps between the cells. Do not use magenta or pink anywhere on the characters. No cell backgrounds, no frames, no borders, no text, no numbers, no logos, no signatures.

Order, left to right:
1. Amamiya: woman, 21, healer explorer, black twin tails tied with black ribbons, frilled black blouse with a small cross pendant, red eye makeup under the eyes, pale skin, sweet but slightly unsettling smile, eyes fixed on the viewer.
2. Ayase: woman, 24, novelist, long dark brown hair loosely tied at the nape and draped over one shoulder, round glasses, cream knit cardigan over a white blouse, holding a fountain pen near her lips, gentle earnest smile.
```
