import { Text } from '../../core/models';

/** Short neutral descriptions for the "About" card of every nutrient the app tracks. */
export const NUTRIENT_ABOUT: Record<string, Text> = {
  kcal: {
    en: 'Calories measure the energy that food provides. Over time, the balance between the energy you eat and the energy you use decides whether weight goes up, down or stays put.',
    uk: 'Калорії вимірюють енергію, яку дає їжа. З часом баланс між тим, що ти з’їдаєш, і тим, що витрачаєш, визначає, чи вага зростає, знижується або тримається.',
  },
  protein: {
    en: 'Protein supplies amino acids that the body uses to build and repair muscle, skin, enzymes and hormones. It also keeps you full for longer than carbs or fat. It gives 4 kcal per gram.',
    uk: 'Білок постачає амінокислоти, з яких організм будує й відновлює м’язи, шкіру, ферменти та гормони. Він також довше підтримує відчуття ситості, ніж вуглеводи чи жири. Дає 4 ккал на грам.',
  },
  fat: {
    en: 'Fat is the most concentrated source of energy, 9 kcal per gram. It carries the fat-soluble vitamins A, D, E and K and is part of every cell membrane and many hormones.',
    uk: 'Жир — найконцентрованіше джерело енергії, 9 ккал на грам. Він переносить жиророзчинні вітаміни A, D, E і K та входить до складу клітинних мембран і багатьох гормонів.',
  },
  carbs: {
    en: 'Carbohydrates are the body’s main quick fuel, 4 kcal per gram. They include sugars, starch and fibre; the brain and working muscles use glucose from them directly.',
    uk: 'Вуглеводи — головне швидке пальне для організму, 4 ккал на грам. До них належать цукри, крохмаль і клітковина; мозок і працюючі м’язи напряму використовують глюкозу з них.',
  },
  netCarbs: {
    en: 'Net carbs are total carbohydrates minus fibre. It is a simple derived figure: fibre is not digested into glucose, so it adds little to the blood sugar load. It has no goal of its own.',
    uk: 'Чисті вуглеводи — це загальні вуглеводи мінус клітковина. Це проста розрахункова величина: клітковина не перетравлюється до глюкози, тож майже не додає до цукрового навантаження. Власної цілі не має.',
  },
  fiber: {
    en: 'Fibre is the part of plant foods the body does not digest. It feeds gut bacteria, slows the absorption of sugar and helps digestion run regularly.',
    uk: 'Клітковина — частина рослинної їжі, яку організм не перетравлює. Вона живить кишкові бактерії, уповільнює всмоктування цукру й допомагає регулярному травленню.',
  },
  sugar: {
    en: 'Sugars are simple carbohydrates found naturally in fruit and milk and added to many processed foods. This total counts both kinds, so it is best read together with added sugars.',
    uk: 'Цукри — прості вуглеводи, які природно містяться у фруктах і молоці та додаються до багатьох оброблених продуктів. Це загальна сума обох видів, тому її краще читати разом із доданим цукром.',
  },
  addedSugar: {
    en: 'Added sugars are sugars put into food during processing or cooking, such as in sweets, soft drinks and sauces. Health guidelines usually suggest keeping them to a small share of daily energy.',
    uk: 'Доданий цукор — це цукор, який додають до їжі під час виробництва чи приготування: у солодощах, напоях, соусах. Рекомендації зазвичай радять утримувати його в малій частці добової енергії.',
  },
  starch: {
    en: 'Starch is the storage carbohydrate of plants, found in grains, potatoes, legumes and bread. The body breaks it down into glucose more slowly than free sugars.',
    uk: 'Крохмаль — запасний вуглевод рослин, який є в крупах, картоплі, бобових і хлібі. Організм розщеплює його до глюкози повільніше, ніж вільні цукри.',
  },
  satFat: {
    en: 'Saturated fat is found mostly in animal products, coconut and palm oil. Dietary guidelines generally advise keeping it moderate and replacing part of it with unsaturated fats.',
    uk: 'Насичені жири містяться переважно в продуктах тваринного походження, кокосовій та пальмовій оліях. Харчові рекомендації зазвичай радять помірну кількість і часткову заміну ненасиченими жирами.',
  },
  monoFat: {
    en: 'Monounsaturated fats are found in olive oil, avocados and many nuts. They are a common part of the Mediterranean eating pattern.',
    uk: 'Мононенасичені жири є в оливковій олії, авокадо та багатьох горіхах. Вони — звичайна частина середземноморського типу харчування.',
  },
  polyFat: {
    en: 'Polyunsaturated fats include the omega-3 and omega-6 families, which the body cannot make itself. They come from fish, seeds, nuts and vegetable oils.',
    uk: 'Поліненасичені жири включають родини омега-3 та омега-6, які організм не здатен створити сам. Їх дають риба, насіння, горіхи та рослинні олії.',
  },
  omega3: {
    en: 'Omega-3 fats are essential fatty acids found in oily fish, flaxseed, chia and walnuts. They are used in cell membranes and in the brain and eyes.',
    uk: 'Омега-3 — незамінні жирні кислоти, які є в жирній рибі, льоні, чіа та волоських горіхах. Вони використовуються в мембранах клітин, мозку й очах.',
  },
  omega6: {
    en: 'Omega-6 fats are essential fatty acids found in vegetable oils, nuts and seeds. Most diets already supply them in good amounts.',
    uk: 'Омега-6 — незамінні жирні кислоти, які містяться в рослинних оліях, горіхах і насінні. Більшість раціонів уже дають їх у достатній кількості.',
  },
  transFat: {
    en: 'Trans fats occur in small amounts in dairy and meat, and in industrially hardened oils. Guidelines advise keeping their intake as low as practical.',
    uk: 'Трансжири в невеликій кількості є в молочних і м’ясних продуктах, а також у промислово оброблених оліях. Рекомендації радять тримати їх споживання якомога меншим.',
  },
  cholesterol: {
    en: 'Cholesterol is a waxy substance the body makes itself and also gets from animal foods such as eggs, meat and dairy. For most people, saturated fat in the diet affects blood cholesterol more than dietary cholesterol does.',
    uk: 'Холестерин — воскоподібна речовина, яку організм виробляє сам і отримує з тваринної їжі: яєць, м’яса, молочних продуктів. Для більшості людей на холестерин у крові сильніше впливають насичені жири, ніж холестерин з їжі.',
  },
  his: {
    en: 'Histidine is an essential amino acid: the body cannot make enough of it, so it must come from food. It is used to build proteins and to make histamine and the antioxidant carnosine. Meat, fish, dairy, eggs and soy are good sources.',
    uk: 'Гістидин — незамінна амінокислота: організм не здатен виробити її достатньо, тож вона має надходити з їжі. Вона йде на побудову білків, а також на утворення гістаміну та антиоксиданта карнозину. Добрі джерела — м’ясо, риба, молочні продукти, яйця та соя.',
  },
  ile: {
    en: 'Isoleucine is an essential branched-chain amino acid. Muscles use it as a building block and as a fuel during exercise, and it takes part in haemoglobin formation. Meat, fish, eggs, dairy, legumes and seeds provide it.',
    uk: 'Ізолейцин — незамінна амінокислота з розгалуженим ланцюгом. М’язи використовують її як будівельний матеріал і як пальне під час навантаження, вона також бере участь в утворенні гемоглобіну. Її дають м’ясо, риба, яйця, молочні продукти, бобові та насіння.',
  },
  leu: {
    en: 'Leucine is an essential branched-chain amino acid and the one most strongly linked to starting muscle protein synthesis after a meal. It is one of the most plentiful amino acids in most proteins: dairy, meat, eggs, soy and legumes are rich in it.',
    uk: 'Лейцин — незамінна амінокислота з розгалуженим ланцюгом, яка найсильніше пов’язана із запуском синтезу м’язового білка після їжі. У більшості білків вона належить до найпоширеніших амінокислот: багаті на неї молочні продукти, м’ясо, яйця, соя та бобові.',
  },
  lys: {
    en: 'Lysine is an essential amino acid needed for building protein, making collagen and carnitine, and absorbing calcium. Cereals contain little of it, while meat, fish, dairy, eggs and legumes are rich in it.',
    uk: 'Лізин — незамінна амінокислота, потрібна для побудови білків, утворення колагену та карнітину й засвоєння кальцію. У злаках її мало, натомість багато в м’ясі, рибі, молочних продуктах, яйцях і бобових.',
  },
  met: {
    en: 'Methionine is an essential sulphur-containing amino acid. It starts the building of every protein and supplies sulphur for other compounds such as cysteine and creatine. Eggs, fish, meat, dairy and Brazil nuts are good sources; the goal here is for methionine on its own.',
    uk: 'Метіонін — незамінна амінокислота, що містить сірку. З неї починається побудова кожного білка, і вона постачає сірку для інших сполук, зокрема цистеїну та креатину. Добрі джерела — яйця, риба, м’ясо, молочні продукти та бразильські горіхи; ціль тут стосується лише метіоніну.',
  },
  phe: {
    en: 'Phenylalanine is an essential amino acid. The body turns part of it into tyrosine and from there into dopamine and adrenaline, so the recommended amount counts phenylalanine together with tyrosine. Meat, fish, eggs, dairy and soy contain it.',
    uk: 'Фенілаланін — незамінна амінокислота. Частину її організм перетворює на тирозин, а далі на дофамін та адреналін, тому рекомендовану кількість рахують для фенілаланіну разом із тирозином. Він є в м’ясі, рибі, яйцях, молочних продуктах і сої.',
  },
  thr: {
    en: 'Threonine is an essential amino acid used in collagen, elastin and the proteins of the gut lining and immune system. Dairy, meat, fish, eggs, legumes and seeds are good sources.',
    uk: 'Треонін — незамінна амінокислота, яка потрібна для колагену, еластину та білків слизової кишечника й імунної системи. Добрі джерела — молочні продукти, м’ясо, риба, яйця, бобові та насіння.',
  },
  trp: {
    en: 'Tryptophan is an essential amino acid and the least abundant in food. The body makes serotonin, melatonin and some niacin from it. Poultry, dairy, eggs, oats, nuts and seeds contain it.',
    uk: 'Триптофан — незамінна амінокислота, якої в їжі найменше. З неї організм утворює серотонін, мелатонін і частину ніацину. Він є в птиці, молочних продуктах, яйцях, вівсі, горіхах і насінні.',
  },
  val: {
    en: 'Valine is an essential branched-chain amino acid. Muscles use it for growth and repair and as a fuel during exercise. Dairy, meat, fish, eggs, soy and legumes are good sources.',
    uk: 'Валін — незамінна амінокислота з розгалуженим ланцюгом. М’язи використовують її для росту та відновлення і як пальне під час навантаження. Добрі джерела — молочні продукти, м’ясо, риба, яйця, соя та бобові.',
  },
  ala: {
    en: 'Alanine is a non-essential amino acid: the body makes it itself. It carries nitrogen from muscles to the liver and helps the liver produce glucose when needed. It is common in most protein foods, so no target is set for it by default.',
    uk: 'Аланін — замінна амінокислота: організм виробляє її сам. Вона переносить азот із м’язів до печінки й допомагає печінці утворювати глюкозу за потреби. Вона поширена в більшості білкових продуктів, тому за замовчуванням ціль для неї не встановлено.',
  },
  arg: {
    en: 'Arginine is a non-essential amino acid that the body makes, though growing children and some illnesses can raise the need. It is used to produce nitric oxide, which relaxes blood vessels. Nuts, seeds, meat, fish and legumes are rich in it. No target is set by default.',
    uk: 'Аргінін — замінна амінокислота, яку організм виробляє, хоча потреба може зростати в дітей, що ростуть, і за деяких хвороб. З нього утворюється оксид азоту, що розслабляє судини. Багаті на нього горіхи, насіння, м’ясо, риба та бобові. За замовчуванням ціль не встановлено.',
  },
  asp: {
    en: 'Aspartic acid is a non-essential amino acid made by the body. It takes part in the urea cycle, which clears ammonia, and in energy production in cells. It occurs in most protein foods, and no target is set for it by default.',
    uk: 'Аспарагінова кислота — замінна амінокислота, яку виробляє організм. Вона бере участь у циклі сечовини, що виводить аміак, і у виробленні енергії в клітинах. Вона є в більшості білкових продуктів, і за замовчуванням ціль для неї не встановлено.',
  },
  cys: {
    en: 'Cystine is the double form of cysteine, a non-essential amino acid that the body makes from methionine. It gives proteins such as hair, skin and nails their strength and is used to make glutathione. Eggs, poultry, dairy, oats and legumes contain it. No target is set by default.',
    uk: 'Цистин — подвійна форма цистеїну, замінної амінокислоти, яку організм утворює з метіоніну. Він надає міцності білкам волосся, шкіри та нігтів і йде на створення глутатіону. Його містять яйця, птиця, молочні продукти, овес і бобові. За замовчуванням ціль не встановлено.',
  },
  glu: {
    en: 'Glutamic acid is the most abundant non-essential amino acid in food and an important fuel and signalling molecule in the gut and brain. It gives the savoury, umami taste of cheese, tomatoes and meat. No target is set for it by default.',
    uk: 'Глутамінова кислота — найпоширеніша в їжі замінна амінокислота, а також важливе пальне й сигнальна молекула в кишечнику та мозку. Вона дає соковитий смак умамі сиру, помідорам і м’ясу. За замовчуванням ціль для неї не встановлено.',
  },
  gly: {
    en: 'Glycine is the smallest amino acid. The body makes it, and uses it in collagen, in creatine and in glutathione. Gelatin, bone broth, poultry skin and fish are especially rich in it. No target is set for it by default.',
    uk: 'Гліцин — найпростіша амінокислота. Організм виробляє її сам і використовує для колагену, креатину та глутатіону. Особливо багаті на неї желатин, кістковий бульйон, шкіра птиці та риба. За замовчуванням ціль для неї не встановлено.',
  },
  pro: {
    en: 'Proline is a non-essential amino acid, and a main component of collagen, the protein of skin, tendons and cartilage. The body makes it from glutamic acid. It is plentiful in dairy, meat, gelatin and wheat. No target is set by default.',
    uk: 'Пролін — замінна амінокислота й один з основних складників колагену, білка шкіри, сухожилків і хрящів. Організм утворює його з глутамінової кислоти. Його багато в молочних продуктах, м’ясі, желатині та пшениці. За замовчуванням ціль не встановлено.',
  },
  ser: {
    en: 'Serine is a non-essential amino acid that the body makes. It is used to build proteins, cell membranes and the nervous system’s signalling molecules. It is found in most protein foods such as eggs, soy, meat and dairy. No target is set by default.',
    uk: 'Серин — замінна амінокислота, яку виробляє організм. Він використовується для побудови білків, клітинних мембран і сигнальних молекул нервової системи. Він є в більшості білкових продуктів, як-от яйця, соя, м’ясо та молочні продукти. За замовчуванням ціль не встановлено.',
  },
  tyr: {
    en: 'Tyrosine is a non-essential amino acid that the body makes from phenylalanine. It is the starting point for dopamine, adrenaline and thyroid hormones. Cheese, meat, fish, eggs and soy contain it. No target of its own is set by default; it is counted with phenylalanine.',
    uk: 'Тирозин — замінна амінокислота, яку організм утворює з фенілаланіну. З нього починається вироблення дофаміну, адреналіну та гормонів щитоподібної залози. Його містять сир, м’ясо, риба, яйця та соя. Власної цілі за замовчуванням немає; його враховують разом із фенілаланіном.',
  },
  vitA: {
    en: 'Vitamin A supports vision, the immune system and skin. It comes ready-made from liver, eggs and dairy, and as carotenoids from orange and dark green vegetables.',
    uk: 'Вітамін A підтримує зір, імунну систему та шкіру. Він надходить готовим із печінки, яєць і молочних продуктів, а також у вигляді каротиноїдів з помаранчевих і темно-зелених овочів.',
  },
  vitC: {
    en: 'Vitamin C helps make collagen, supports the immune system and improves the absorption of iron from plant foods. Citrus, peppers, berries and cabbage are good sources.',
    uk: 'Вітамін C бере участь у створенні колагену, підтримує імунітет і покращує засвоєння заліза з рослинної їжі. Добрі джерела — цитрусові, перець, ягоди та капуста.',
  },
  vitD: {
    en: 'Vitamin D helps the body absorb calcium and supports bones, muscles and immunity. Skin makes it in sunlight; food sources include oily fish, eggs and fortified products.',
    uk: 'Вітамін D допомагає засвоювати кальцій і підтримує кістки, м’язи та імунітет. Шкіра виробляє його на сонці; з їжі його дають жирна риба, яйця та збагачені продукти.',
  },
  vitE: {
    en: 'Vitamin E is a fat-soluble antioxidant that protects cell membranes. Nuts, seeds and vegetable oils are the main sources.',
    uk: 'Вітамін E — жиророзчинний антиоксидант, що захищає клітинні мембрани. Головні джерела — горіхи, насіння та рослинні олії.',
  },
  vitK: {
    en: 'Vitamin K is needed for normal blood clotting and for bone proteins. Leafy greens such as spinach and kale are rich sources.',
    uk: 'Вітамін K потрібен для нормального згортання крові та білків кісткової тканини. Багаті на нього листові зелені овочі, як-от шпинат і капуста кале.',
  },
  b1: {
    en: 'Thiamine (B1) helps turn carbohydrates into energy and supports nerves. Whole grains, pork, legumes and sunflower seeds contain it.',
    uk: 'Тіамін (B1) допомагає перетворювати вуглеводи на енергію та підтримує нерви. Він є в цільних зернах, свинині, бобових і насінні соняшнику.',
  },
  b2: {
    en: 'Riboflavin (B2) takes part in energy metabolism and keeps skin and eyes healthy. Dairy, eggs, meat and fortified cereals are common sources.',
    uk: 'Рибофлавін (B2) бере участь в енергетичному обміні та підтримує здоров’я шкіри й очей. Поширені джерела — молочні продукти, яйця, м’ясо та збагачені крупи.',
  },
  b3: {
    en: 'Niacin (B3) is used in energy metabolism and DNA repair. It comes from meat, fish, peanuts and whole grains, and the body can also make some from the amino acid tryptophan.',
    uk: 'Ніацин (B3) використовується в енергетичному обміні та відновленні ДНК. Його дають м’ясо, риба, арахіс і цільні зерна; частину організм також утворює з амінокислоти триптофану.',
  },
  b5: {
    en: 'Pantothenic acid (B5) is part of coenzyme A, which the body needs to use fats and carbohydrates for energy. It is widespread in foods, so shortage is rare.',
    uk: 'Пантотенова кислота (B5) входить до складу коензиму A, потрібного для використання жирів і вуглеводів як енергії. Вона є майже в усіх продуктах, тож нестача трапляється рідко.',
  },
  b6: {
    en: 'Vitamin B6 helps the body process protein and make neurotransmitters and haemoglobin. Poultry, fish, potatoes and bananas are good sources.',
    uk: 'Вітамін B6 допомагає організму обробляти білок і створювати нейромедіатори та гемоглобін. Добрі джерела — птиця, риба, картопля й банани.',
  },
  b7: {
    en: 'Biotin (B7) helps enzymes that break down fats, carbohydrates and protein. Eggs, nuts, seeds and liver contain it.',
    uk: 'Біотин (B7) допомагає ферментам, що розщеплюють жири, вуглеводи та білки. Він є в яйцях, горіхах, насінні та печінці.',
  },
  b9: {
    en: 'Folate (B9) is needed to make DNA and new cells, and is especially important before and during early pregnancy. Leafy greens, legumes and fortified grains provide it.',
    uk: 'Фолат (B9) потрібен для створення ДНК і нових клітин, а особливо важливий до вагітності та на її початку. Його дають листові овочі, бобові та збагачені зернові.',
  },
  b12: {
    en: 'Vitamin B12 supports nerves and red blood cell formation. It is found almost only in animal foods and fortified products, so people eating no animal products often use supplements.',
    uk: 'Вітамін B12 підтримує нерви та утворення еритроцитів. Він міститься майже лише в тваринних продуктах і збагачених продуктах, тому люди без тваринної їжі часто приймають добавки.',
  },
  choline: {
    en: 'Choline is used to build cell membranes and the neurotransmitter acetylcholine. Eggs, meat, fish and soy are among the richest sources.',
    uk: 'Холін використовується для побудови клітинних мембран і нейромедіатора ацетилхоліну. Серед найбагатших джерел — яйця, м’ясо, риба та соя.',
  },
  calcium: {
    en: 'Calcium is the main mineral of bones and teeth and is also needed for muscle contraction and nerve signals. Dairy, canned fish with bones, tofu and some greens provide it.',
    uk: 'Кальцій — головний мінерал кісток і зубів, також потрібний для скорочення м’язів і передачі нервових сигналів. Його дають молочні продукти, консервована риба з кістками, тофу та деякі зелені овочі.',
  },
  iron: {
    en: 'Iron is a part of haemoglobin, which carries oxygen in the blood. Red meat, liver and shellfish have the type that is absorbed best; legumes and greens have a type that is absorbed better with vitamin C.',
    uk: 'Залізо входить до складу гемоглобіну, який переносить кисень у крові. Червоне м’ясо, печінка та молюски містять форму, що засвоюється найкраще; бобові та зелень — форму, яка краще засвоюється разом із вітаміном C.',
  },
  magnesium: {
    en: 'Magnesium takes part in hundreds of enzyme reactions, including muscle and nerve function and energy production. Nuts, seeds, whole grains and legumes are good sources.',
    uk: 'Магній бере участь у сотнях ферментативних реакцій, зокрема у роботі м’язів і нервів та виробленні енергії. Добрі джерела — горіхи, насіння, цільні зерна та бобові.',
  },
  phosphorus: {
    en: 'Phosphorus works with calcium in bones and teeth and is part of DNA and cell energy molecules. It is plentiful in dairy, meat, fish, nuts and grains.',
    uk: 'Фосфор разом із кальцієм утворює кістки та зуби й входить до складу ДНК та енергетичних молекул клітин. Його багато в молочних продуктах, м’ясі, рибі, горіхах і зернових.',
  },
  potassium: {
    en: 'Potassium helps balance fluids and supports nerves, muscles and normal blood pressure. Potatoes, beans, bananas, leafy greens and yoghurt are rich in it.',
    uk: 'Калій допомагає підтримувати водний баланс і підтримує нерви, м’язи та нормальний тиск. Багаті на нього картопля, квасоля, банани, листові овочі та йогурт.',
  },
  sodium: {
    en: 'Sodium helps regulate fluid balance and nerve signals. Most of it in the diet comes from salt added in processed and restaurant food, and guidelines advise keeping the total moderate.',
    uk: 'Натрій допомагає регулювати водний баланс і нервові сигнали. Більшість його в раціоні надходить із солі в обробленій і ресторанній їжі, а рекомендації радять тримати загальну кількість помірною.',
  },
  zinc: {
    en: 'Zinc supports the immune system, wound healing and taste. Meat, shellfish, legumes, seeds and dairy contain it.',
    uk: 'Цинк підтримує імунну систему, загоєння ран і смакові відчуття. Він є в м’ясі, молюсках, бобових, насінні та молочних продуктах.',
  },
  copper: {
    en: 'Copper helps the body use iron and build connective tissue and takes part in energy production. Shellfish, nuts, seeds and organ meats are rich sources.',
    uk: 'Мідь допомагає організму використовувати залізо, будувати сполучну тканину та бере участь у виробленні енергії. Багаті джерела — молюски, горіхи, насіння та субпродукти.',
  },
  manganese: {
    en: 'Manganese is needed in small amounts for bone formation and for enzymes that handle carbohydrates, protein and antioxidants. Whole grains, nuts, legumes and tea contain it.',
    uk: 'Марганець потрібен у малих кількостях для формування кісток і для ферментів, що працюють з вуглеводами, білками та антиоксидантами. Він є в цільних зернах, горіхах, бобових і чаї.',
  },
  selenium: {
    en: 'Selenium is a trace mineral that supports thyroid function and antioxidant enzymes. Brazil nuts, fish, meat and eggs are good sources; the amount in plants depends on the soil.',
    uk: 'Селен — мікроелемент, що підтримує роботу щитоподібної залози й антиоксидантних ферментів. Добрі джерела — бразильські горіхи, риба, м’ясо та яйця; у рослинах його кількість залежить від ґрунту.',
  },
  iodine: {
    en: 'Iodine is needed to make thyroid hormones. Seafood, dairy, eggs and iodised salt are the usual sources.',
    uk: 'Йод потрібен для вироблення гормонів щитоподібної залози. Звичайні джерела — морепродукти, молочні продукти, яйця та йодована сіль.',
  },
  chromium: {
    en: 'Chromium is a trace mineral that takes part in how the body handles insulin and glucose. Small amounts are found in meat, whole grains, broccoli and nuts.',
    uk: 'Хром — мікроелемент, що бере участь у тому, як організм працює з інсуліном і глюкозою. Невеликі кількості є в м’ясі, цільних зернах, броколі та горіхах.',
  },
  molybdenum: {
    en: 'Molybdenum is a trace mineral used by a few enzymes that process amino acids and other compounds. Legumes, grains and nuts are the main sources.',
    uk: 'Молібден — мікроелемент, який потрібен кільком ферментам, що обробляють амінокислоти та інші сполуки. Головні джерела — бобові, зернові та горіхи.',
  },
  water: {
    en: 'This is the water contained in the food you log. It counts only part of your fluid intake: drinks you do not log, and water you drink plainly, are not included.',
    uk: 'Це вода, що міститься в їжі, яку ти записуєш. Вона становить лише частину всієї рідини: напої, яких ти не записуєш, і звичайна питна вода сюди не входять.',
  },
  caffeine: {
    en: 'Caffeine is a stimulant found in coffee, tea, cocoa, energy drinks and some medicines. Many health agencies consider up to about 400 mg a day acceptable for most healthy adults.',
    uk: 'Кофеїн — стимулятор, що міститься в каві, чаї, какао, енергетиках і деяких ліках. Багато медичних організацій вважають прийнятною для більшості здорових дорослих кількість до приблизно 400 мг на добу.',
  },
  alcohol: {
    en: 'Alcohol provides 7 kcal per gram and no other nutrients of note. It is counted in grams of pure alcohol; one standard drink is roughly 10–14 g.',
    uk: 'Алкоголь дає 7 ккал на грам і більше жодних помітних поживних речовин. Його рахують у грамах чистого спирту; одна стандартна порція — приблизно 10–14 г.',
  },
};
