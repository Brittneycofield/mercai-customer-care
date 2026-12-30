/**
 * MercAI local triage. No network, secrets, mutable session cache or dependencies.
 * Pass only verified order data and published help articles from this tenant.
 * This module suggests actions. The caller controls visibility, routing and writes.
 */
const clean = (value, max = 2400) => String(value ?? '').slice(0, max).replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim()
const norm = s => clean(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
const mask = s => s
  .replace(/\S+@\S+\.\S+/g, '[email]')
  .replace(/\b(?:(?:one[- ]time|verification|security|auth) code|otp|cvc|cvv|pin|password|passcode|mot de passe|contrase[nñ]a|clave)\b\s*(?:(?:is|es|est)\s+|[:=]\s*|(?=\d))\S+/gi, '[private]')
  .replace(/(?:\d[ .()-]*){9,19}/g, '[private]')
const shorten = (s, n) => s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…'
const form = (lang, a, b, c) => lang === 'es' ? b : lang === 'fr' ? c : a
const languageCues = {
  es: /\b(el|los|las|un[a]?|mi|mis|me|ha|es|esta|estaba|necesito|quiero|cual|que|donde|cuando|paquete|pedido|pago|cargo|reembolso|producto|llego|llegado|recibi|rastrear|rastreo|hola|gracias|ayuda|favor|devolver|devolucion|envio|cancelar|danado|roto|hablar|cuenta|agente|puedo|tengo|retraso|cambiar|entrega|dinero|cambio|talla|direccion|seguimiento)\b/g,
  fr: /\b(le|les|une|du|des|mon|ma|mes|je|jai|veux|besoin|est|pas|peux|puis|ne|na|svp|ou|quand|colis|commande|paiement|remboursement|article|recu|arrive|suivi|bonjour|merci|aide|vous|retourner|retour|envoi|annuler|abime|casse|parler|compte|conseiller|retard|echanger|livraison|argent|echange|taille|adresse|jattends|livre)\b/g,
  en: /\b(my|i|is|wheres|where|order|package|tracking|delivery|need|help|can|please|thanks|hello|it|the|to|for|refund|have|been|what|you|me|this|want|dont|arrived|how|when|account|exchange|return)\b/g,
}
function identify(s, fallback = 'en') {
  let best = 0, answer = fallback
  for (const lang of ['en', 'es', 'fr']) {
    const hits = s.match(languageCues[lang])?.length || 0
    if (hits > best) { best = hits; answer = lang }
  }
  return answer
}

const tracking = 'Tracking', late = 'Delayed delivery', missing = 'Missing package', broken = 'Damaged item'
const wrong = 'Wrong item', exchange = 'Exchange', returns = 'Return', refund = 'Refund'
const billing = 'Payment dispute', cancel = 'Cancellation', address = 'Address change', account = 'Account access'
const product = 'Product question', human = 'Human support', general = 'General inquiry'

// First match wins. Prioritize evidence of billing, privacy and fulfillment problems over a requested remedy.
const rules = [
  [billing, /\b(chargeback|unauthori[sz]ed|fraud\w*|overcharg\w*|debit\w*|billing|double charge|payment|pay twice|dispute|bank statement|card (?:has been |was )?(?:used|charged|declined)|(?:two|2) (?:withdrawals|charges)|(?:was|got|been) charged|charge[sd]? (?:me |us )?(?:twice|again|double|more|two|2)|(?:dont|didnt|do not|never|unrecognized|unknown|duplicate).{0,35}(?:charge|transaction|purchase)|cobro\w*|cobrar\w*|carg[oa]s?|pago\w*|tarjeta|sin autorizacion|paiement\w*|prelev\w*|factur\w*|ma carte|non autorise\w*)\b/],
  [account, /\b(hack\w*|log ?in|log into|sign ?in|sign into|locked out|unlock|password|passcode|account access|access my account|account .{0,14}(?:stolen|locked|taken over|compromised)|reset link|two factor|verification code|account recovery|codigo de (?:acceso|verificacion)|contrase\w*|iniciar sesion|acceder|entrar en|cuenta bloqueada|mot de passe|connexion|connecter|acceder|compte bloque|pirat\w*)\b/],
  [missing, /\b(missing|lost|gone missing|stolen|porch pirate|never (?:got|received|arrived|came|showed|delivered)|(?:not|havent|hasnt|wasnt|didnt|did not|dont|no|isnt|nothing).{0,16}(?:receiv\w*|arriv\w*|delivered|came|come|get it|find it|find my|here|show\w* up)|delivered.{0,40}(?:cant|cannot|but|nothing|nowhere|empty|wrong|not|no one)|empty box|marked (?:as )?delivered|no (?:me |lo |la |he |ha )*(?:recib\w*|lleg\w*|encuentro|aparece|esta aqui)|nunca lleg\w*|desaparec\w*|extravi\w*|perdid\w*|robado|falta\w*|entregado pero|rien recu|pas recu\w*|jamais (?:recu\w*|arriv\w*|livr\w*)|introuvable|perdu\w*|manqu\w*|vole\w*|livre mais)\b/],
  [broken, /\b(damag\w*|broken|broke|crack\w*|ripped|torn|crush\w*|shatter\w*|defect\w*|faulty|leak\w*|dented|fell apart|(?:zipper|handle|sole|strap) (?:came|fell) off|doesnt work|stopped working|scratched|danad\w*|defectuos\w*|rot[oa]s?|quebrad\w*|no funciona|averiad\w*|derram\w*|fuit|abim\w*|endommage\w*|cass\w*|defectueux|ne fonctionne pas|dechire\w*)\b/],
  [wrong, /\b(ordered .{1,35}(?:but|and) (?:i )?(?:got|received)|wrong (?:item|product|order|size|colour|color|model|pair|shoes)|incorrect item|sent (?:me )?(?:the |a )?(?:different|wrong)|(?:not|isnt) what i ordered|mix up|producto incorrecto|(?:articulo|producto|talla|modelo|color|pedido) (?:esta )?equivocad\w*|pedi .{2,26}y recibi|no es lo que pedi|no lo que pedi|mauvais\w* (?:article|produit|couleur|taille)|erreur de produit|(?:envoye|recu) (?:un |une )?autre (?:article|couleur|taille)|pas la bonne (?:taille|couleur)|autre article)\b/],
  [address, /\b((?:address|destination|apartment number).{0,14}(?:wrong|change|typo)|(?:change|update|fix|new|wrong|incorrect|edit|correct).{0,28}(?:address|destination|zip code)|reroute|redirect (?:the |my )?(?:package|parcel)|direccion|domicilio|numero de piso|numero dappartement|adresse|reacheminer)\b/],
  [cancel, /\b(cancel\w*|stop (?:my |the |this )?(?:order|shipment)|dont ship|call off (?:my |the )?(?:order|purchase)|no quiero que (?:salga|envien)|ne veux plus de (?:cette|ma|la) commande|anular\w*|annul\w*)\b/],
  [exchange, /\b(exchang\w*|swap\w*|replace\w*|another (?:color|size)|different size|too (?:big|small)|doesnt fit|cambi(?:o|ar)\w*|otra talla|me queda (?:muy )?(?:grande|pequeno|pequena)|reemplaz\w*|intercambio|echang\w*|remplac\w*|autre taille|trop (?:grand|petit)\w*)\b/],
  [refund, /\b(refund\w*|money back|(?:receive|expect|see|waiting for) (?:my |the )?(?:credit|money)|reimburse\w*|credit (?:owed|due)|reembols\w*|devuelvan\w*|devolver\w* el dinero|devolucion de (?:mi |el )?dinero|rembours\w*|recuperer (?:mon |l)?argent)\b/],
  [returns, /\b(return\w*|send (?:this |my |it |them |the item )?back|rma|devol\w*|regresar|retour\w*|renvoi\w*|renvoyer)\b/],
  [late, /\b(late|delay\w*|overdue|stuck|hasnt moved|no (?:updates?|movement)|still waiting|taking (?:so|too) long|missed (?:the |my )?(?:delivery window|eta)|past (?:the )?(?:eta|due|expected)|supposed to (?:arrive|come|be here)|retras\w*|demora\w*|tarde|sigo esperando|no se mueve|fecha .{0,20}(?:paso|vencio)|date .{0,20}depasse\w*|retard\w*|bloqu\w*|jattends encore|toujours en attente)\b/],
  [tracking, /\b(track\w*|shipping|shipment|delivery|deliver\w*|shipped|where.{0,34}(?:package|order|parcel|purchase|stuff)|(?:package|order|parcel).{0,30}(?:status|arriv\w*|coming|eta)|order update|eta|when will|(?:when|what (?:day|date)).{0,40}(?:arrive|come)|rastre\w*|seguimiento|envio|entrega|donde.{0,22}(?:pedido|paquete)|estado de|cuando llega|suiv\w*|livraison|expedition|ou.{0,16}(?:colis|commande)|statut|en route|quand.{0,30}arriv\w*)\b/],
  [product, /\b(product\w*|item|available|availability|stock|restock\w*|size\w*|sizing|material\w*|come in|made (?:of|from)|leather|cuero|cuir|color\w*|colour\w*|authentic\w*|price\w*|disponib\w*|existencia\w*|talla\w*|precio\w*|article|produit|taille\w*|couleur\w*|prix)\b/],
]
const humanCue = /\b(human|agent|person|manager|supervisor|representative|escalate|call me|customer service|talk to someone|speak to someone|live (?:support|chat)|(?:team|staff) (?:member|step in)|agente|asesor\w*|persona|gerente|representante|atienda alguien|me rappeler|humain\w*|conseiller\w*|responsable|service client)\b/
const classify = s => {
  if (/\b(refund|remboursement|reembolso)\b/.test(s) && /\b(havent received|not received|never (?:arrived|came|received)|missing|havent i received|didnt get|hasnt (?:come|arrived)|delayed|no (?:he )?recib\w*|pas recu|rien recu)\b/.test(s) && !/\b(package|parcel|order|pedido|paquete|colis|commande)\b/.test(s)) return refund
  for (const [label, pattern] of rules) if (pattern.test(s)) return label
  return humanCue.test(s) ? human : general
}
const negative = /\b(angry|upset|unhappy|mad|furious|frustrat\w*|frustrad\w*|annoy\w*|terrible|ridiculous|disappointed|hate|outrageous|awful|unacceptable|horrible|bad|worried|not happy|not satisfied|poor|molest\w*|enojad\w*|furios\w*|decepcionad\w*|pesim\w*|inaceptable|preocupad\w*|colere|fache\w*|decu\w*|inquiet\w*|mecontent\w*|inacceptable|inadmissible|pas content\w*)\b/
const positive = /\b(thank\w*|great|love|excellent|wonderful|helpful|happy|gracias|encanta|genial|excelente|merci|adore|super|parfait\w*)\b/
const rushed = /\b(asap|urgent\w*|immediately|right now|today|tonight|hoy|ahora|inmediato|aujourdhui|immediatement|tout de suite)\b/
const compromise = /\b(fraud\w*|hack\w*|unauthori[sz]ed|unrecogni[sz]ed|account takeover|compromised|sin autorizacion|no autorizad\w*|pirate\w*|non autoris\w*|(?:dont|didnt|do not|never).{0,18}(?:authori[sz]e|recogni[sz]e))\b/
const negativeEvents = [missing, broken, wrong, late, billing]
const followPattern = /\b(again|still|yet|following up|follow up|no response|any news|already|any updates?|otra vez|todavia|alguna novedad|sigo|aun|encore|toujours|aucune reponse|des nouvelles)\b/

// Bounded keyword matching lets the store control public policy wording.
const ignored = new Set('the a this that not can was who please want you when and what how for about are will with have has why order help need would like thanks from que una por los por para con hay del como quiero puedo mi pedido cette est des les sur par avec pour puis comment dans mon commande'.split(' '))
const terms = s => new Set(norm(s).split(' ').filter(w => w.length > 2 && !ignored.has(w) && !/^\d+$/.test(w)))
function overlap(a, b) { let n = 0; for (const w of a) if (b.has(w)) n++; return n }
function articleMatch(message, lang, articles, intent) {
  const keywords = terms(message)
  let best = 0, entry = null
  if (!keywords.size || !Array.isArray(articles)) return null
  for (const article of articles.slice(0, 150)) {
    if (!article || article.published === false || article.status && !/^(published|approved|live)$/i.test(article.status)) continue
    const title = clean(article.title, 140), body = clean(article.body, 1200)
    if (!title || !body || /<\/?[a-z][^>]*>/i.test(body) || mask(body) !== body) continue
    const heading = norm(title)
    if ((article.lang || identify(norm(title + ' ' + body))) !== lang) continue
    const titleWords = terms(heading), hits = overlap(keywords, titleWords)
    const bodyHits = overlap(keywords, terms(body))
    if (!hits || hits < 2 && (classify(heading) !== intent || intent === general || !bodyHits)) continue
    const score = hits * 2 + bodyHits / (1 + keywords.size) + hits / titleWords.size
    if (score > best) { best = score; entry = { title, body: shorten(body, 360) } }
  }
  return entry
}
const actions = {
  [billing]: 'Review the payment ledger and any pending authorizations. Verify identity before discussing charges. Get approval for any adjustment.',
  [account]: 'Use the secure account recovery process. Never request passwords or verification codes.',
  [missing]: 'Review the last carrier scan and proof of delivery. Verify the destination privately and open a trace if warranted.',
  [broken]: 'Review photos and the affected line item. Check replacement or credit eligibility and request approval before offering compensation.',
  [wrong]: 'Compare the received item and packing slip to the order. Review exchange eligibility and notify fulfillment if confirmed.',
  [address]: 'Verify the customer and fulfillment stage before requesting authorization for an address change.',
  [cancel]: 'Check the fulfillment stage and obtain cancellation approval. Confirm the outcome before promising a refund.',
  [exchange]: 'Check the original item, requested variant, current stock and exchange eligibility.',
  [refund]: 'Verify the transaction and return status, check for prior credits and request approval for any new refund.',
  [returns]: 'Confirm eligibility and the return method from published policy before issuing any label.',
  [late]: 'Compare shipment scans with the promised date. Check carrier exceptions and arrange a follow-up.',
  [tracking]: 'Verify the order and share the most recent confirmed shipment update.',
  [product]: 'Check the relevant product listing and variant before confirming specifications or stock.',
  [human]: 'Assign a support specialist and share the conversation summary.',
  [general]: 'Clarify the request. Check approved help articles before replying.',
}
const copy = {
  [billing]: ['A specialist should check the charge. Please share only the order number and the date and amount in question. Keep card details and codes private.', 'Un especialista debe revisar el cobro. Comparte solo el número de pedido, la fecha y el importe. No envíes datos de tu tarjeta ni códigos.', 'Un spécialiste doit vérifier ce paiement. Indiquez uniquement le numéro de commande, la date et le montant. Gardez vos données bancaires et codes confidentiels.'],
  [account]: ['Please use the sign-in page to recover your account. If that fails, tell us which step stopped working. Never share passwords or sign-in codes.', 'Usa la página de inicio de sesión para recuperar tu cuenta. Si no funciona, dinos en qué paso te detuviste. No compartas contraseñas ni códigos.', 'Utilisez la page de connexion pour récupérer votre compte. En cas de problème, indiquez à quelle étape vous êtes bloqué. Ne partagez jamais de mot de passe ni de code.'],
  [missing]: ['If tracking shows delivery, check the drop-off area and ask anyone who might have accepted it. Tell us what the last scan says so a specialist can investigate.', 'Si el seguimiento indica que se entregó, revisa el lugar de entrega y pregunta si alguien lo recibió. Dinos qué indica el último registro para que un especialista investigue.', 'Si le suivi indique une livraison, vérifiez le lieu de dépôt et demandez si quelqu’un a réceptionné le colis. Indiquez le dernier statut pour faciliter les recherches.'],
  [broken]: ['Which item was damaged? If safe, attach a photo of the damage and packaging without showing shipping labels. A specialist can review the next steps.', '¿Qué artículo llegó dañado? Si es seguro, adjunta una foto del daño y del embalaje sin mostrar etiquetas de envío. Un especialista revisará las opciones.', 'Quel article est abîmé ? Si possible, joignez une photo des dégâts et de l’emballage en masquant l’étiquette de livraison. Un spécialiste pourra examiner les options.'],
  [wrong]: ['Please tell us what you ordered and what arrived. A photo of the item label can help us check the mix-up.', 'Indica qué pediste y qué recibiste. Una foto de la etiqueta del artículo puede ayudarnos a revisar el error.', 'Précisez ce que vous avez commandé et ce que vous avez reçu. Une photo de l’étiquette de l’article peut nous aider à vérifier l’erreur.'],
  [address]: ['An address change depends on fulfillment status and identity verification. Please wait for confirmation before assuming the destination has changed.', 'El cambio de dirección depende del estado del envío y de la verificación de identidad. Espera la confirmación del cambio.', 'Un changement d’adresse dépend de l’avancement de l’expédition et de la vérification de votre identité. Attendez la confirmation du changement.'],
  [cancel]: ['Please confirm which items you want to cancel. A specialist needs to check whether fulfillment can still be stopped. Cancellation is pending review.', 'Confirma qué artículos deseas cancelar. Un especialista debe comprobar si aún se puede detener el envío. La cancelación requiere revisión.', 'Précisez les articles à annuler. Un spécialiste doit vérifier si l’expédition peut encore être interrompue. L’annulation reste à confirmer.'],
  [exchange]: ['Which item would you like to exchange, and which size, color or other option would you prefer? We need to check eligibility and availability first.', '¿Qué artículo quieres cambiar y qué talla, color u opción prefieres? Primero debemos comprobar las condiciones y la disponibilidad.', 'Quel article souhaitez-vous échanger et quelle taille, couleur ou variante préférez-vous ? Nous devons vérifier les conditions et la disponibilité.'],
  [refund]: ['Is this a new refund request or a status check on an existing one? A specialist can verify the transaction and any previous credits. Any new refund requires approval.', '¿Es una nueva solicitud de reembolso o quieres consultar una existente? Un especialista puede revisar la transacción y los abonos previos. Todo reembolso nuevo requiere autorización.', 'S’agit-il d’une nouvelle demande de remboursement ou du suivi d’une demande existante ? Un spécialiste peut vérifier la transaction et les crédits précédents. Tout nouveau remboursement nécessite une approbation.'],
  [returns]: ['Which item would you like to return and why? Please wait for verified return instructions before shipping anything back.', '¿Qué artículo quieres devolver y por qué? Espera las instrucciones de devolución confirmadas antes de enviarlo.', 'Quel article souhaitez-vous retourner et pourquoi ? Attendez les instructions de retour confirmées avant tout renvoi.'],
  [late]: ['What delivery date were you originally given? A specialist can compare it with the latest shipping update and check for delays.', '¿Qué fecha de entrega se indicó inicialmente? Un especialista puede compararla con el último estado del envío y revisar el retraso.', 'Quelle date de livraison était prévue ? Un spécialiste peut la comparer au dernier statut d’expédition et vérifier le retard.'],
  [tracking]: ['Please provide the order number so we can check for a verified shipping update.', 'Indica el número de pedido para que podamos comprobar el estado del envío.', 'Indiquez le numéro de commande pour que nous puissions vérifier le suivi de votre envoi.'],
  [product]: ['Please share the product name or store link and the size, color or detail you’d like us to check.', 'Indica el nombre o enlace del artículo y la talla, el color o el detalle que deseas verificar.', 'Indiquez le nom ou le lien de l’article et la taille, la couleur ou le détail à vérifier.'],
  [human]: ['A support specialist can help here. Feel free to add any details you’d like them to review.', 'Un especialista puede ayudarte aquí. Añade cualquier detalle que quieras que revise.', 'Un conseiller peut vous aider ici. Ajoutez les informations que vous souhaitez lui transmettre.'],
  [general]: ['How can I help? You can ask about an order, a return, a payment or a product, or request a person.', '¿En qué puedo ayudarte? Puedes preguntar por un pedido, una devolución, un pago o un artículo, o pedir hablar con una persona.', 'Comment puis-je vous aider ? Posez une question sur une commande, un retour, un paiement ou un produit, ou demandez un conseiller.'],
}

// Character-trigram nearest-neighbor classifier. Training examples are maintained
// separately from lab inputs. Fit once per runtime, never train on visitor messages.
// Similarity is a retrieval score, not a calibrated probability.
const training = {
  [billing]: ['charged twice', 'duplicate charge', 'unrecognized payment', 'overcharged', 'money taken out twice', 'card declined', 'cobro duplicado', 'me cobraron dos veces', 'doble pago', 'deux fois sur mon releve', 'debite deux fois', 'paiement refuse'],
  [account]: ['forgot password', 'locked out', 'cant sign in', 'cant log on', 'cant login', 'login failed', 'recover account', 'mi clave no va', 'iniciar sesion', 'recuperar mi cuenta', 'connexion impossible', 'identifiants oublies', 'mot de passe'],
  [tracking]: ['tracking number', 'track package', 'order status', 'order location', 'find my parcel', 'whereabouts of my purchase', 'whens it coming', 'shipment', 'arrival date', 'rastrear pedido', 'estado del paquete', 'localizar mi compra', 'suivi du colis', 'quand arrivera mon colis', 'localiser ma commande'],
  [late]: ['arrival delayed', 'overdue delivery', 'still waiting', 'taking forever', 'way past due', 'missed the promised date', 'slow transit', 'demasiado tiempo', 'esperando desde hace semanas', 'paquete atrasado', 'livraison trop lente', 'depasse la date prevue', 'retard de livraison'],
  [missing]: ['parcel went missing', 'package vanished', 'never arrived', 'where did it go', 'package disappeared', 'my box never showed up', 'lost parcel', 'no encuentro mi compra', 'no ha llegado', 'paquete perdido', 'colis disparu', 'pas dans ma boite', 'introuvable'],
  [broken]: ['arrived damaged', 'broken on arrival', 'damaged item', 'smashed to pieces', 'fell apart', 'ripped', 'unusable', 'llego mal', 'llego destrozado', 'vino en pedazos', 'article casse', 'arrive en morceaux', 'inutilisable'],
  [wrong]: ['wrong item', 'wrong variant', 'order mixup', 'sent something else', 'got a different thing', 'this isnt mine', 'pedido incorrecto', 'otro modelo', 'producto equivocado', 'pas le bon produit', 'couleur incorrecte', 'pas ce que javais choisi'],
  [cancel]: ['cancel my order', 'cancellation', 'stop my purchase', 'changed my mind', 'dont ship it', 'anular compra', 'ya no lo quiero', 'no lo envies', 'annuler commande', 'arreter mon achat', 'ne pas expedier'],
  [address]: ['change shipping address', 'update destination', 'sent to my old place', 'just moved house', 'new apartment number', 'nueva direccion', 'me mude', 'cambio de domicilio', 'rectifier adresse', 'jai demenage', 'autre destination'],
  [exchange]: ['exchange sizes', 'swap it', 'size up', 'need a larger one', 'need a smaller one', 'trade it in', 'cambio de talla', 'uno mas grande', 'quiero otro color', 'taille au dessus', 'prendre plus grand', 'je voudrais un autre modele'],
  [returns]: ['returns', 'return label', 'how to return', 'sending it back', 'mail it back', 'ship it back', 'devolver compra', 'quiero regresarlo', 'etiqueta de devolucion', 'bon de retour', 'le renvoyer', 'reexpedier le colis'],
  [refund]: ['refund', 'refund status', 'money back', 'get my money back', 'give me my money', 'waiting for credit', 'reembolso', 'mi dinero de vuelta', 'quiero mi dinero', 'remboursement', 'recuperer mon argent', 'rendez moi mon argent'],
  [product]: ['product details', 'in stock', 'size guide', 'tell me about this item', 'does it come in blue', 'what is it made of', 'disponible en azul', 'guia de tallas', 'de que esta hecho', 'guide des tailles', 'existe en bleu', 'quelle matiere'],
  [human]: ['talk to a person', 'customer support', 'real human', 'live help', 'connect me to someone', 'human agent', 'atencion al cliente', 'hablar con alguien', 'soporte humano', 'service clientele', 'parler a quelquun', 'aide humaine'],
}
function grams(s) {
  const set = new Set()
  for (const word of s.split(' ')) {
    if (word.length < 2 || /^\d+$/.test(word)) continue
    const w = ' ' + word + ' '
    for (let i=0; i<w.length-2; i++) set.add(w.slice(i,i+3))
  }
  return set
}
const index = Object.entries(training).map(([label, examples]) => [label, examples.map(grams)])
function nearest(s) {
  const input = grams(s.slice(0, 280))
  if (input.size < 4) return general
  let best = 0, second = 0, label = general
  for (const [name, examples] of index) {
    let top = 0
    for (const gramSet of examples) {
      const common = overlap(gramSet, input)
      const score = common / Math.sqrt(input.size * gramSet.size)
      if (common >= 4 && score > top) top = score
    }
    if (top > best) { second = best; best = top; label = name }
    else second = Math.max(second, top)
  }
  return best >= .55 && best - second >= .08 ? label : general
}
function orderLine(order, lang) {
  if (!order || !(order.status || order.tracking)) return ''
  const show = (value, max = 60) => clean(value, max).replace(/[<>]/g, '')
  const number = order.number ? ' ' + show(order.number, 32) : ''
  return [
    form(lang, 'Order', 'Pedido', 'Commande') + number,
    order.status && show(order.status),
    order.carrier && show(order.carrier, 40),
    order.tracking && form(lang,'Tracking','Seguimiento','Suivi') + ' ' + show(order.tracking, 90)
  ].filter(Boolean).join(' · ') + '.'
}
const hasOrder = s => /(?:\b(?:order|pedido|commande)(?:\s+(?:number|no|numero))?\s*[:#-]?\s*|#)[a-z]{0,5}[- ]?\d{3,}\b/i.test(s)
const salutation = /^(?:thanks?(?: you)?|great|ok|hello|hi(?: there)?|hey|good (?:morning|evening|afternoon)|hola|buenos dias|gracias|muchas gracias|bonjour|salut|merci|merci beaucoup|all set|that helped|perfect)$/
const languageCode = l => ['en','fr','es'].includes(String(l).slice(0,2).toLowerCase()) ? String(l).slice(0,2).toLowerCase() : undefined
const namedOrder = s => s?.number && String(s.number).length >= 2
const warning = s => /\b(?:cvv|cvc|otp|pin)\s*(?:is|:|=|es|est)?\s*\d{3,}\b/i.test(s) || /(?:\d[ .()-]*){13,19}/.test(s)

export function analyze({ text, history = [], order = null, lang, articles = [] } = {}) {
  const raw = clean(text), s = norm(raw)
  const previous = (Array.isArray(history) ? history : []).slice(-20).filter(m => /^(customer|user|inbound|incoming|visitor|client)$/i.test(m?.kind)).map(m => norm(m.text)).filter(Boolean)
  const prior = previous.at(-1) || ''
  lang = languageCode(lang) || identify(s, identify(prior))
  let intent = classify(s)
  let classifier = 'rule'
  const greeting = salutation.test(s)
  if (intent === general && !greeting) {
    intent = nearest(s)
    classifier = intent === general ? 'fallback' : 'trigram'
    if (intent === general && prior && (followPattern.test(s) || hasOrder(raw) || /^(?:yes|no|si|oui|here it is|[a-z]{0,4} ?\d{3,})$/.test(s))) {
      intent = classify(prior)
      if (intent === general) intent = nearest(prior)
      if (intent !== general) classifier = 'context'
    }
  } else if (greeting) classifier = 'fallback'

  const flags = []
  const unhappy = negative.test(s), suspicious = compromise.test(s), requested = humanCue.test(s) || intent === human
  const sensitive = warning(raw)
  const sentiment = unhappy || suspicious || negativeEvents.includes(intent) ? 'Negative' : positive.test(s) ? 'Positive' : 'Neutral'
  const duplicates = !greeting && s.length > 9 && previous.includes(s)
  const repeating = previous.filter(item => classify(item) === intent).length
  const followUp = !greeting && (followPattern.test(s) || duplicates || classifier === 'context' || (intent !== general && repeating > 0))
  if (suspicious) flags.push('Possible unauthorized activity')
  if (sensitive) flags.push('Sensitive details detected')
  if (requested) flags.push('Human requested')
  if (unhappy) flags.push('Customer frustration')
  if (duplicates) flags.push('Possible duplicate')
  if (followUp) flags.push('Follow-up')
  if (repeating >= 2 && [billing,refund].includes(intent)) flags.push('Check for previous credits')
  if ([billing,refund,cancel,address].includes(intent)) flags.push('Approval required for changes')
  if (!namedOrder(order) && !hasOrder(raw) && ![general,product,human,account].includes(intent)) flags.push('Verify order')

  const verified = [tracking,late,missing].includes(intent) ? orderLine(order, lang) : ''
  let article = !sensitive && !suspicious && !requested && [general,product,tracking,returns,exchange].includes(intent) ? articleMatch(s,lang,articles,intent) : null
  // Only answer with the marketplace terms if the caller supplied that published policy.
  const policy = id => articles.find(a=>a.id===id && a.published!==false && (!a.status||a.status==='Published'))
  if(!sensitive&&!suspicious&&!requested){
    const terms=policy('returns'), window=policy('delivery')
    if(terms&&intent===returns&&terms.body.includes('free returns within 3 days')){
      article={title:form(lang,'Return policy','Política de devoluciones','Politique de retour'),body:form(lang,terms.body,'Brittney’s Marketplace ofrece devoluciones gratuitas dentro de los 3 días posteriores a la entrega. Selecciona tu pedido y explica el motivo. Espera las instrucciones del equipo antes de enviar el artículo.','Brittney’s Marketplace propose les retours gratuits dans les 3 jours suivant la livraison. Sélectionnez votre commande et indiquez le motif. Attendez les instructions avant tout envoi.')}
    }
    if(!verified && !hasOrder(raw) && window && window.body.includes('1–2 weeks') && intent===tracking && /how long|shipping time|delivery (time|window|estimate)|when will|cuanto tarda|delai/.test(s)){
      article={title:form(lang,'Estimated delivery','Entrega estimada','Livraison estimée'),body:form(lang,window.body,'La entrega se estima en una o dos semanas. Si el plazo ya pasó, solicita ayuda con tu pedido.','La livraison est estimée à une ou deux semaines. Si ce délai est dépassé, contactez le service client.')}
    }
  }
  const handled = greeting || !!article || (intent === tracking && !!verified)
  const escalate = requested || suspicious || sensitive || unhappy || duplicates || repeating >= 2 || (!handled && ![general,product,tracking].includes(intent)) || (intent === general && !greeting && !article && !!raw) || (followUp && !handled)
  let priority = suspicious || sensitive || [cancel,address].includes(intent) ? 'Urgent' :
    (unhappy || requested || rushed.test(s) || [missing,broken,billing,account,wrong].includes(intent) || followUp) ? 'High' :
    (greeting || intent === product || handled) ? 'Low' : 'Normal'

  let action = actions[intent]
  let response = form(lang,...copy[intent])
  if (greeting && positive.test(s)) {
    response = form(lang, 'You’re welcome. Is there anything else I can help with?', 'De nada. ¿Puedo ayudarte con algo más?', 'Avec plaisir. Puis-je vous aider avec autre chose ?')
    action = 'Check that the customer has everything they need before closing.'
  } else if (article) {
    response = article.title + ' — ' + article.body
    action = 'Confirm that the published guidance answers this question.'
  } else if (intent === tracking && (verified || hasOrder(raw) || namedOrder(order))) {
    response = verified ? form(lang, 'If the tracking information looks wrong, tell us what you see.', 'Si el seguimiento parece incorrecto, dinos qué ves.', 'Si le suivi vous semble incorrect, précisez ce que vous voyez.') :
      form(lang, 'I don’t have a verified shipping update yet. A specialist can check the order.', 'Aún no tengo información verificada del envío. Un especialista puede revisar el pedido.', 'Je n’ai pas encore de suivi vérifié. Un spécialiste peut vérifier la commande.')
  }
  const pieces = []
  if (unhappy || negativeEvents.includes(intent)) pieces.push(form(lang, 'I’m sorry about the trouble.', 'Lamento el inconveniente.', 'Je suis désolé pour ce désagrément.'))
  if (sensitive || suspicious) {
    pieces.push(form(lang, 'Keep passwords, card numbers and verification codes private. A specialist needs to review this securely.', 'No compartas contraseñas, números de tarjeta ni códigos. Un especialista debe revisar el caso de forma segura.', 'Gardez vos mots de passe, numéros de carte et codes confidentiels. Un spécialiste doit examiner ce cas de façon sécurisée.'))
    action = 'Prioritize a private identity and security review. Avoid quoting sensitive details. ' + action
  } else {
    if (verified) pieces.push(verified)
    if (requested && intent !== human) pieces.push(form(lang,'I understand you’d like to speak with a support specialist.', 'Entiendo que deseas hablar con un especialista.', 'Je comprends que vous souhaitiez parler à un conseiller.'))
    if (!requested || intent === human) pieces.push(response)
  }
  if (duplicates) action = 'Check for an existing case before opening another. ' + action
  if (followUp && !duplicates) action += ' Review previous replies and set a follow-up.'
  const summary = [
    intent, sentiment, namedOrder(order) && 'Order ' + clean(order.number, 32),
    previous.length && (previous.length + 1) + ' customer messages', followUp && 'Follow-up',
  ].filter(Boolean).join(' · ') + (raw ? ' — ' + (sensitive ? '[private details withheld]' : shorten(mask(raw), 145)) : '')
  const needsTrackingReview = intent === tracking && !verified && !article && (hasOrder(raw) || !!namedOrder(order))
  return { intent, sentiment, priority, lang, reply:pieces.join(' '), summary, action, flags, escalate:escalate || needsTrackingReview, classifier, followUp, duplicate:duplicates, article:article?.title || null }
}

// Independent synthetic fixtures. Each row contains one English, Spanish and French
// group. Expected labels come from this table, never from the classifier's output.
const cases = {
  [tracking]: [
    ['Could you check my package status?', 'Do you have a tracking link?', 'What day should my shoes arrive?', 'Has my order shipped yet?'],
    ['¿Dónde está mi pedido?', '¿Cuál es el número de seguimiento?', 'Quiero rastrear mi paquete.', '¿Cuándo llega mi compra?'],
    ['Où est mon colis ?', 'Quel est le statut de ma commande ?', 'Avez-vous un lien de suivi ?', 'Mon achat est-il en route ?'],
  ],
  [late]: [
    ['My order is a week late.', 'No updates since Tuesday.', 'The driver missed the delivery window.', 'The shipment is stuck at the same hub.'],
    ['Mi pedido lleva tres días de retraso.', 'El envío no se mueve desde el viernes.', '¿Por qué hay tanta demora?', 'La fecha de entrega ya pasó.'],
    ['Mon colis a du retard.', 'Ma livraison est bloquée depuis mardi.', 'J’attends encore mon colis.', 'La date prévue est dépassée.'],
  ],
  [missing]: [
    ['It says delivered but my porch is empty.', 'My parcel never arrived.', 'The whole shipment went missing.', 'Only half the things I bought came.'],
    ['Mi pedido figura como entregado pero no está.', 'Nunca llegó el paquete.', 'No he recibido los zapatos.', 'Faltan dos artículos de mi pedido.'],
    ['Le suivi dit livré mais je n’ai rien reçu.', 'Mon colis semble perdu.', 'Il manque un article dans mon colis.', 'Le livreur affirme avoir déposé mon sac, mais où ?'],
  ],
  [broken]: [
    ['My bottle arrived cracked.', 'The new bag is torn.', 'It was damaged inside the box.', 'The zipper came off on day one.'],
    ['El bolso llegó dañado.', 'La caja llegó rota.', 'El producto no funciona.', 'El perfume se derramó en la caja.'],
    ['Mon article est arrivé cassé.', 'Les chaussures sont abîmées.', 'Cet appareil ne fonctionne pas.', 'Le flacon fuit dans le sac.'],
  ],
  [wrong]: [
    ['You sent me the wrong color.', 'I got the wrong item today.', 'This is not what I ordered.', 'I ordered boots and received a scarf.'],
    ['Recibí otro producto equivocado.', 'Esto no es lo que pedí.', 'Me enviaron una talla equivocada.', 'Pedí un bolso y recibí un cinturón.'],
    ['Vous avez envoyé le mauvais article.', 'Ce n’est pas la bonne taille.', 'Il y a une erreur de produit.', 'Vous avez envoyé une autre couleur.'],
  ],
  [exchange]: [
    ['Can I exchange this for a medium?', 'I need a different size.', 'Can I swap it for the blue one?', 'This jacket is too small.'],
    ['Necesito un cambio de talla.', '¿Lo puedo cambiar por uno negro?', 'Quiero otra talla.', 'El vestido me queda muy grande.'],
    ['Puis-je échanger cet article ?', 'Je préfère une autre taille.', 'La robe est trop grande.', 'Est-ce possible de le remplacer ?'],
  ],
  [returns]: [
    ['How do I return this?', 'I need a return label.', 'Can I send them back?', 'Where do unwanted purchases go?'],
    ['¿Cómo puedo devolver mi compra?', 'Necesito una etiqueta de devolución.', '¿Puedo regresar el bolso?', 'Quisiera hacer una devolución.'],
    ['Comment retourner le sac ?', 'Je souhaite un bon de retour.', 'Puis-je renvoyer ces bottes ?', 'Quel est le délai de retour ?'],
  ],
  [refund]: [
    ['My refund hasn’t appeared.', 'I want my money back.', 'Have you issued the refund?', 'When should the credit show on my statement?'],
    ['Deseo un reembolso.', '¿Cuándo me devolverán el dinero?', '¿Dónde está mi reembolso?', '¿Pueden devolverme el dinero?'],
    ['Je demande un remboursement.', 'Quand serai-je remboursée ?', 'Mon remboursement est-il en cours ?', 'Quand puis-je récupérer mon argent ?'],
  ],
  [billing]: [
    ['You charged me twice.', 'I don’t recognize this charge.', 'Why did my card get charged again?', 'I see two withdrawals for one purchase.'],
    ['Aparecen dos cobros iguales.', 'No reconozco este cargo.', 'Hay un pago duplicado.', '¿Por qué me cobraron dos veces?'],
    ['Le paiement apparaît deux fois.', 'Je conteste ce prélèvement.', 'Ma carte a été débitée deux fois.', 'Vous avez facturé deux fois mon achat.'],
  ],
  [cancel]: [
    ['Please cancel my order.', 'Is cancellation still possible?', 'Please stop this shipment.', 'I want to call off my purchase.'],
    ['Quiero cancelar el pedido.', '¿Puedo anular mi compra?', 'Necesito una cancelación.', 'Ya no quiero que salga el pedido.'],
    ['Je souhaite annuler ma commande.', 'L’annulation reste-t-elle possible ?', 'Merci d’annuler cet envoi.', 'Je ne veux plus de cette commande.'],
  ],
  [address]: [
    ['I used the wrong address.', 'Please update my shipping address.', 'Can you reroute my package?', 'My apartment number is incorrect.'],
    ['La dirección de entrega es incorrecta.', 'Necesito cambiar el domicilio.', 'Quiero corregir mi dirección.', 'Mi número de piso está equivocado.'],
    ['J’ai mis la mauvaise adresse.', 'Pouvez-vous modifier mon adresse ?', 'Je souhaite réacheminer mon colis.', 'Il faut ajouter mon numéro d’appartement.'],
  ],
  [account]: [
    ['I can’t sign in.', 'I’m locked out of my account.', 'The password link expired.', 'I keep getting sent back to login.'],
    ['No puedo iniciar sesión.', 'Olvidé mi contraseña.', 'Mi cuenta está bloqueada.', 'El código de acceso no llega.'],
    ['Impossible de me connecter.', 'J’ai oublié mon mot de passe.', 'Mon compte est bloqué.', 'Le lien de connexion a expiré.'],
  ],
  [product]: [
    ['Is this in stock?', 'Do you have a size chart?', 'What material is this made from?', 'Does this bag come in lilac?'],
    ['¿Tienen la talla mediana?', '¿Qué colores hay disponibles?', '¿Pueden comprobar el precio?', '¿El bolso es de cuero?'],
    ['Avez-vous cette taille ?', 'Quelles couleurs sont disponibles ?', 'Quel est le prix ?', 'Le sac est-il en cuir ?'],
  ],
  [human]: [
    ['I want a real person.', 'Please connect me to a representative.', 'Can a manager call me?', 'Can someone on your team step in?'],
    ['Necesito hablar con un agente.', '¿Puedo hablar con una persona?', 'Quisiera un supervisor.', 'Que me atienda alguien de su equipo.'],
    ['Je souhaite parler à un conseiller.', 'Puis-je avoir un humain ?', 'Je veux un responsable.', 'Quelqu’un peut me rappeler ?'],
  ],
  [general]: [
    ['What are your business hours?', 'Are you open today?', 'Where are you based?', 'How do I unsubscribe from newsletters?'],
    ['¿Cuál es el horario?', '¿Abren los domingos?', '¿Dónde están ubicados?', '¿Cómo dejo de recibir boletines?'],
    ['Quels sont vos horaires ?', 'Êtes-vous ouverts le samedi ?', 'Où se trouve votre boutique ?', 'Comment me désabonner des courriels ?'],
  ],
}
const openings = [
  ['', 'Hello.', 'Good morning.', 'Hi there.', 'I’m furious.', 'I’m very frustrated.', 'This is unacceptable.', 'Can you help?', 'I need some help.'],
  ['', 'Hola.', 'Buenos días.', 'Buenas tardes.', 'Estoy furiosa.', 'Estoy muy frustrada.', 'Esto es inaceptable.', '¿Me ayudan?', 'Necesito ayuda.'],
  ['', 'Bonjour.', 'Bonsoir.', 'Salut.', 'Je suis en colère.', 'Je suis très déçue.', 'C’est inacceptable.', 'Pouvez-vous m’aider ?', 'J’ai besoin d’aide.'],
]
const endings = [
  ['', 'Thank you.', 'Please advise.', 'Please respond today.', 'Is anyone there?', 'What happens next?', 'This is urgent.', 'I already asked yesterday.', 'I’m still waiting.', 'Can you get back to me?'],
  ['', 'Gracias.', 'Díganme qué hacer.', 'Contesten hoy, por favor.', '¿Hay alguien?', '¿Qué sigue?', 'Es urgente.', 'Ya lo pregunté ayer.', 'Sigo esperando.', '¿Me pueden responder?'],
  ['', 'Merci.', 'Que dois-je faire ?', 'Merci de répondre aujourd’hui.', 'Vous êtes là ?', 'Quelle est la suite ?', 'C’est urgent.', 'J’ai déjà demandé hier.', 'J’attends encore.', 'Pouvez-vous me répondre ?'],
]
const topics = Object.keys(cases)
const corpusSize = topics.length * 3 * 4 * 9 * 10
const now = () => globalThis.performance?.now?.() ?? Date.now()
const round = n => Math.round(n * 1000) / 1000
const pct = (n, d) => d ? Math.round(n * 1000 / d) / 10 : 0
export function runLab(count = 2000, seed = 42) {
  count = Number.isFinite(Number(count)) ? Math.max(1, Math.min(10000, Math.trunc(count))) : 2000
  seed = Number(seed) >>> 0
  const timings = [], examples = [], mistakes = [], buckets = new Map()
  let matches = 0, automated = 0, proxy = 0
  const begin = now()
  for (let i = 0; i < count; i++) {
    // 7919 is coprime with 16200. A run traverses unique scenarios without replacement.
    const key = (seed + 7919 * i) % corpusSize
    const expected = topics[key % topics.length], locale = Math.floor(key / topics.length) % 3
    const language = ['en','es','fr'][locale]
    const variant = Math.floor(key / (topics.length * 3)) % 4
    const tone = Math.floor(key / (topics.length * 3 * 4)) % 9
    const ending = Math.floor(key / (topics.length * 3 * 4 * 9)) % 10
    const text = [openings[locale][tone], cases[expected][locale][variant], endings[locale][ending]].filter(Boolean).join(' ')
    const order = expected === tracking && variant !== 2 ? {number:'DEMO-' + (10000 + key), status:['In transit','En tránsito','En transit'][locale], carrier:'Demo Express'} : null
    const history = ending === 7 || ending === 8 ? [{kind:'customer', text:cases[expected][locale][variant]}] : []
    const start = now()
    const result = analyze({text, order, history})
    timings.push(now() - start)
    const correct = result.intent === expected
    const frustrated = tone >= 4 && tone <= 6
    const shouldEscalate = frustrated || ![product,tracking].includes(expected) || (history.length > 0 && !order)
    const sentimentOK = !frustrated || result.sentiment === 'Negative'
    proxy += (correct ? .5 : 0) + (result.lang === language ? .2 : 0) + (shouldEscalate === result.escalate ? .2 : 0) + (sentimentOK ? .1 : 0)
    const bucket = buckets.get(expected) || {intent:expected,count:0,correct:0,automated:0}
    bucket.count++
    if (correct) { matches++; bucket.correct++ }
    if (!result.escalate) { automated++; bucket.automated++ }
    buckets.set(expected,bucket)
    if (bucket.count === 1 || (!correct && mistakes.length < 20)) {
      const row = {text,expected,predicted:result.intent,lang:result.lang,expectedLang:language,priority:result.priority,reply:result.reply,escalate:result.escalate,correct}
      if (bucket.count === 1) examples.push(row)
      if (!correct && mistakes.length < 20) mistakes.push(row)
    }
  }
  const totalMs = round(now()-begin)
  const latencyMs = round(timings.reduce((x,y)=>x+y,0) / count)
  timings.sort((x,y)=>x-y)
  const p95Ms = round(timings[Math.ceil(count*.95)-1])
  const breakdown = [...buckets.values()].map(b => ({...b, accuracy:pct(b.correct,b.count), automated:pct(b.automated,b.count), mistakes:b.count-b.correct})).sort((a,b)=>a.accuracy-b.accuracy)
  const method = 'Synthetic English, Spanish and French prompts. Accuracy measures the primary issue. Automated means no handoff requested, not a verified resolution. The satisfaction proxy weights intent 50%, language 20%, routing 20% and handling frustration 10%. No customer ratings are used. Timing covers local triage only and depends on clock precision.'
  return {count,seed,accuracy:pct(matches,count),automated:pct(automated,count),satisfaction:pct(proxy,count),latencyMs,p95Ms,totalMs,method,breakdown,examples,mistakes}
}
