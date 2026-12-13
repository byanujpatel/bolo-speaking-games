// Word lists shared by every game. Edit here; everything else reads from these.
const set = (s) => new Set(s.trim().split(/\s+/).map((w) => w.toLowerCase()));

// Fillers: multi-word phrases are matched as phrases. "like," only counts before a comma.
export const FILLERS = [
  'basically', 'literally', 'actually', 'you know', 'i mean', 'kind of', 'sort of', 'so yeah', 'whatever',
  'matlab', 'toh phir', 'um', 'umm', 'uh', 'uhh', 'hmm', 'er', 'or something', 'and stuff', 'you see',
  'मतलब', 'बेसिकली', 'तो फिर',
];
export const HEDGES = [
  'maybe', 'i think', 'probably', 'i guess', 'i feel like', 'hopefully', 'i suppose', 'not sure', 'might be', 'i believe maybe',
  'शायद', 'मुझे लगता है', 'shayad', 'mujhe lagta hai',
];

export const CONNECTORS = [
  'because', 'so', 'therefore', 'but', 'however', 'also', 'and then', 'then', 'after that', 'first', 'firstly', 'second',
  'secondly', 'third', 'finally', 'for example', 'for instance', 'that is why', "that's why", 'which means', 'as a result',
  'in short', 'overall', 'besides', 'moreover', 'plus', 'although', 'though', 'since', 'while', 'instead', 'otherwise',
  'this', 'that', 'it', 'they', 'he', 'she', 'these', 'those', 'next', 'later', 'meanwhile', 'similarly', 'on the other hand',
  'kyunki', 'isliye', 'lekin', 'phir', 'aur', 'क्योंकि', 'इसलिए', 'लेकिन', 'फिर', 'और',
];

export const STOP = set(`
a an the and or but if then so of to in on at by for with from as is are was were be been being am do does did done
have has had having i me my mine myself we us our ours you your yours he him his she her hers it its they them their theirs
this that these those there here what which who whom whose when where why how all any both each few more most other some such
no nor not only own same than too very can will just should now would could may might must shall also into over under
again further once about above below up down out off through during before after while because until against between
get got go going went gone come came make made say said know think see look want like one two yeah okay ok oh um uh really
lot thing things way well even still much many also let lets i'm it's don't that's there's you're we're they're can't
isn't didn't doesn't won't i've i'll i'd
hai hain ka ki ke ko se mein main hum tum aap kya nahi nahin bhi aur toh yeh ye woh wo tha thi ho hota hoti kar karo karna
raha rahi rahe gaya gayi na ji abhi phir par bas ek kuch sab mera meri tera teri apna uska unka
है हैं का की के को से में मैं हम तुम आप क्या नहीं भी और तो ये वो था थी हो कर रहा रही गया गई ना जी एक कुछ सब मेरा मेरी
`);

export const HINDI_ROMAN = set(`
hai hain ka ki ke ko se mein main hum tum aap kya nahi nahin bhi aur toh yeh woh tha thi hota hoti karna karo kar raha rahi rahe
gaya gayi accha achha acha bahut kuch sab matlab yaar bhai haan ji abhi phir kyunki lekin bas chalo theek thik wala wali mera meri
tera teri apna unka uska kaise kab kahan kitna kaun hoga hogi dekho suno samjha samjhe pata chal jaldi bilkul zaroor arre arey
mujhe tujhe humein hume unhe unko usko isko usse isse inka iska unki uski hamara hamari tumhara tumhari aapka aapki naam pasand
ghar khana paani raat kal aaj subah shaam dost logon sach jhoot pyaar zindagi kaam paisa paise bada badi bade chhota chhoti chhote
bura buri sundar mast sahi galat waise aise jaise kyun kyon isliye waha yaha wahan yahan upar neeche niche andar bahar saath baad
pehle fir sirf zyada jyada thoda thodi bohot bahot hamesha kabhi behen didi maa beta beti chacha chachi nana nani dadi dada bolo
bolna kehna kaha suna dekha aaya aayi aaye jao jaana aana khao piyo rakho lekar dekhna sunna milna mila mili socha sochna lagta
lagti laga lagi chahiye chahta chahti sakta sakti sakte raha hua hui hue tha hoon hu kyonki magar agar warna jab
kuchh koi sabse sabko dono teen chaar paanch das sau hazaar pyara pyari khush dukh gussa darr dar mazaa maza bahar shukriya
dhanyavaad namaste haanji chai roti sabzi dal chawal mithai aloo pyaaz gaadi sadak bazaar dukaan kitaab padhai
`);

// Roughly the 1,800 most common English words (+ easy forms). Anything not here, 6+ letters, counts as "rare".
export const COMMON = set(`
a able about above accept across act action activity actually add address admit adult affect after again against age agency
agent ago agree ahead air all allow almost alone along already also although always am america among amount an analysis and
animal another answer any anybody anyone anything anyway appear apple apply approach area argue arm army around arrive art
article artist as ask assume at attack attention attorney audience aunt author authority available avoid away baby back bad
bag ball bank bar base basic bath be beat beautiful because become bed bedroom been beer before begin behavior behind believe
benefit best better between beyond big bike bill billion bird birthday bit black blood blue board boat body book born boss both
bottle bottom box boy brain bread break breakfast bring brother brown budget build building burn bus business busy but butter
buy by cake call came camera campaign can cancer candidate capital car card care career carry case cash cat catch cause cell
center central century certain certainly chair challenge chance change character charge cheap check cheese chicken chief child
children choice choose church cinema citizen city class classroom clean clear clearly climb clock close clothes cloud club coach
coffee cold collection college color colour come comfortable common community company compare complete computer concern
condition conference consider contain continue control cook cool copy corner cost could count country couple course court
cousin cover cow crazy cream create crime crowd cry culture cup current customer cut cute dad daily damage dance danger dark
data date daughter day dead deal dear death debate decade decide decision deep defense degree delicious deliver democrat
describe design desk despite detail determine develop development die diet difference different difficult dinner direction
director dirty discover discuss discussion disease do doctor dog dollar door double doubt down draw dream dress drink drive
driver drop dry during duty each ear early earn earth easily east easy eat economic economy edge education effect effort egg
eight either election else email employee end enemy energy engine engineer enjoy enough enter entire environment equal error
especially establish even evening event ever every everybody everyone everything evidence exactly exam example excited
exciting excuse executive exercise exist expect expensive experience expert explain eye face fact factor fail fair fall family
famous fan far farm fast fat father fear feel feeling festival few field fight figure fill film final finally financial find fine
finger finish fire firm first fish fit five fix flat floor flower fly focus follow food foot football for force foreign forest
forget form former forward four free fresh friend friendly from front fruit full fun funny future game garden gas general
generation get gift girl give glad glass go goal god gold good government grade grandfather grandmother great green ground group
grow growth guess guest gun guy gym hair half hall hand handle hang happen happy hard hat hate have he head health healthy hear
heart heat heavy hello help her here herself hey hi high him himself his history hit hold hole holiday home homework honest hope
horse hospital host hot hotel hour house how however huge human hundred hungry hurt husband ice idea identify if ill image
imagine impact important improve in include including increase indeed india indian individual industry information inside
instead institution interest interesting international interview into investment involve is island issue it item its itself
job join joke journey juice jump just keep key kid kill kind king kitchen knee knife know knowledge lady lake land language
laptop large last late later laugh law lawyer lay lazy lead leader learn least leave left leg legal less lesson let letter
level library lie life light like likely line list listen little live local lock long look lose loss lot loud love lovely low
lucky lunch machine mad magazine main maintain major majority make man manage management manager many map market marriage
married match material matter may maybe me meal mean measure meat media medical medicine meet meeting member memory mention
message metal method middle might mile milk mind minute miss mistake mobile model modern mom moment money monkey month mood
moon more morning most mother mountain mouse mouth move movie much mum music must my myself name nation national natural
nature near nearly necessary neck need neighbour neighbor network never new news newspaper next nice night nine no nobody
noise none nor normal north nose not note nothing notice now number nurse of off offer office officer often oh oil ok okay
old on once one online only open operation opportunity option or orange order organization other others our out outside oven
over own owner page pain paint pair paper parent park part particular partner party pass past patient pattern pay peace pen
people pepper per percent perfect perform performance perhaps period person personal phone photo physical pick picture piece
pink pizza place plan plane plant plate play player please pocket point police policy political politics poor popular
population position positive possible post pot potato power practice prepare present president pressure pretty prevent price
private probably problem process produce product production professional professor program project property protect prove
provide public pull purple purpose push put quality question quick quickly quiet quite race radio rain raise range rate rather
reach read ready real reality realize really reason receive recent recently recognize record red reduce reflect region relate
relationship religious remain remember remove report represent republican require research resource respond response rest
restaurant result return rice rich ride right ring rise risk river road rock role room rule run sad safe salt same sand
save say scene school science scientist score sea season seat second secret section security see seed seek seem sell send
senior sense series serious serve service set seven several sex sexual shake share she sheep ship shirt shoe shoot shop
shopping short shot should shoulder shout show shower sick side sign significant silly similar simple simply since sing
singer single sister sit site situation six size skill skin sky sleep slow small smart smell smile snow so social society
sock soft soldier some somebody someone something sometimes son song soon sorry sort soul sound soup south space speak
special specific speech spend sport spring staff stage stair stand standard star start state statement station stay step
still stock stomach stone stop store storm story strategy street strong student study stuff stupid style subject success
successful such suddenly sugar suggest summer sun super support sure surface surprise sweet swim system table tail take
talk tall task taste tax taxi tea teach teacher team technology teeth telephone television tell ten tend term terrible test
than thank thanks that the theater their them themselves then theory there these they thing think third this those though
thought thousand threat three through throughout throw ticket time tiny tired to today together toilet tomorrow tonight too
tooth top total touch tough tour toward towards town toy trade traffic train travel treat treatment tree trial trip trouble
truck true trust truth try turn tv twice two type uncle under understand unit until up upon us use usually vacation value
various very victim video view village violence visit voice vote wait wake walk wall want war warm wash watch water way we
weak wealth wear weather website wedding week weekend weight welcome well west wet what whatever wheel when where whether which
while white who whole whom whose why wide wife wild will win wind window wine winter wish with within without woman wonder
wonderful wood word work worker world worried worry worse worst would write writer wrong yard yeah year yellow yes yesterday yet
you young your yourself youth zero
is are was were been being has had did does doing done made making said says got gets getting went goes going gone came comes
coming took takes taking gave gives given saw seen knew known told asked used tried felt kept ran sat stood wrote bought brought
caught taught heard held lost met paid sent spent won ate drank drove fell flew forgot grew hid hung led meant rode rose sang
sold slept spoke stole swam threw understood woke wore began begun broke chose drew drunk eaten fallen flown forgotten hidden
ridden risen shown spoken stolen thrown worn written better best worse more most less least children men women people feet teeth
i'm i've i'll i'd you're you've you'll you'd he's she's it's we're we've we'll they're they've they'll that's there's here's
what's who's let's don't doesn't didn't can't couldn't won't wouldn't shouldn't isn't aren't wasn't weren't haven't hasn't hadn't
chai roti dal rice auto rickshaw metro mumbai delhi bhai yaar exam marks hostel canteen cricket bat app apps wifi phone mobile
`);

export const WEAK_WORDS = set('very really good nice bad thing things stuff a-lot lot big small happy sad great awesome okay ok fine pretty');

export const NUMBER_WORDS = {
  zero: 0, one: 1, a: 1, an: 1, single: 1, two: 2, pair: 2, couple: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  hundred: 100, thousand: 1000, ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, sau: 100, hazaar: 1000,
};
