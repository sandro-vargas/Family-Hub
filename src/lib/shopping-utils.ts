export function normalizeIngredientName(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/^bio\s+/i, '');
}

export function detectStoreCategorySlug(rawName: string): string {
  const n = rawName.trim().toLowerCase();
  if (!n) return 'other';

  if (
    /(rüebli|karotte|apfel|äpfel|banane|tomate|gurke|salat|zwiebel|knoblauch|kartoffel|herdöpfel|zucchetti|zucchini|peperoni|paprika|brokkoli|blumenkohl|spinat|pilz|champignon|avocado|zitrone|limette|orange|mandarine|beere|erdbeere|himbeere|heidelbeere|traube|birne|mango|ananas|melone|kohl|lauch|sellerie|ingwer|kräuter|petersilie|basilikum|schnittlauch|koriander|obst|gemüse|früchte)/.test(
      n
    )
  ) {
    return 'produce';
  }
  if (
    /(brot|brötli|gipfeli|zopf|weggli|semmel|baguette|toast|tortilla|wrap|fladenbrot|pita|croissant|kuchen|gebäck|laugen|bürli|knäckebrot)/.test(
      n
    )
  ) {
    return 'bakery';
  }
  if (
    /(poulet|hähnchen|huhn|rind|schwein|kalb|hackfleisch|geschnetzeltes|steak|filet|wurst|bratwurst|cervelat|schinken|speck|salami|aufschnitt|lachs|forelle|thunfisch|fisch|crevetten|garnelen|tofu|seitan|tempeh|vegi|schnitzel|fleisch)/.test(
      n
    )
  ) {
    return 'meat_fish';
  }
  if (
    /(milch|käse|parmesan|mozzarella|gruyere|emmentaler|raclette|fondue|butter|bratbutter|rahm|vollrahm|halbrahm|sahne|joghurt|yogurt|quark|mascarpone|ricotta|frischkäse|hüttenkäse|crème fraîche|creme fraiche|ei|eier|hafermilch|sojamilch|margarine)/.test(
      n
    )
  ) {
    return 'dairy_eggs';
  }
  if (/(tiefkühl|tk-|glace|eiscreme|fischstäbli|tk\s|pommes)/.test(n)) {
    return 'frozen';
  }
  if (
    /(salz|pfeffer|paprikapulver|curry|oregano|zimt|muskat|bouillon|gemüsebouillon|hühnerbouillon|rindsbouillon|öl|olivenöl|rapsöl|sonnenblumenöl|essig|balsamico|senf|mayonnaise|ketchup|sojasauce|backpulver|hefe|vanillezucker|zucker|puderzucker|gewürz)/.test(
      n
    )
  ) {
    return 'spices_oils';
  }
  if (
    /(pasta|spaghetti|penne|teigwaren|nudeln|hörnli|lasagne|reis|risotto|risottoreis|basmatireis|mehl|haferflocken|müesli|cornflakes|linsen|kichererbsen|bohnen|mais|passata|pelati|tomatenmark|pesto|kokosmilch|konfitüre|marmelade|honig|nutella|schokolade|schoggi|chips|nüsse|mandeln|cracker|reiswaffeln|passierte)/.test(
      n
    )
  ) {
    return 'pantry';
  }
  if (
    /(wasser|mineralwasser|saft|orangensaft|apfelsaft|schorle|cola|rivella|eistee|kaffee|kaffeekapseln|tee|bier|wein|weisswein|rotwein|prosecco|sirup|getränk)/.test(
      n
    )
  ) {
    return 'beverages';
  }
  if (
    /(wc-papier|toilettenpapier|haushaltspapier|küchenrolle|spülmittel|abwaschmittel|tabs|geschirrspül|waschmittel|weichspüler|putzmittel|kehrichtsäcke|müllsäcke|alufolie|backpapier|frischhaltefolie|seife|duschgel|shampoo|zahnpasta|zahnbürste|deo|creme|windeln|feuchttücher|taschentücher)/.test(
      n
    )
  ) {
    return 'household_care';
  }

  return 'other';
}
