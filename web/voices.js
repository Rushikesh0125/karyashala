// Languages with both a cast and an ear, and who can be cast in each. Used by the pages and by the server.
export const LANGS = {
  'hi-IN': ['Hindi', 'हिन्दी'], 'ta-IN': ['Tamil', 'தமிழ்'], 'te-IN': ['Telugu', 'తెలుగు'], 'bn-IN': ['Bengali', 'বাংলা'],
  'mr-IN': ['Marathi', 'मराठी'], 'kn-IN': ['Kannada', 'ಕನ್ನಡ'], 'ml-IN': ['Malayalam', 'മലയാളം'], 'gu-IN': ['Gujarati', 'ગુજરાતી'],
  'pa-IN': ['Punjabi', 'ਪੰਜਾਬੀ'], 'od-IN': ['Odia', 'ଓଡ଼ିଆ'], 'en-IN': ['English', 'English'],
};
const v = (s) => s.split(' ');
// [men, women], plainest first: everyday voices, because the acting is the actor's job. Languages with few voices borrow Hindi speakers, who can read them.
export const VOICES = {
  'hi-IN': [v('kabir_hi_conversational rahul_hi_conversational amit_hi_conversational manan_hi_conversational sumit_hi_conversational'), v('shreya_hi_conversational simran_hi_conversation kavya_hi_conversational roopa_hi_conversational ritu_hi_conversation')],
  'ta-IN': [v('vijay_ta_narration arun_ta_customer gokul_ta_narration'), v('nila_ta_customer meenakshi_ta_narration thenmozhi_ta_customer')],
  'te-IN': [v('venkat_te_narration srinath_te_customer tarun_te_narration'), v('kavitha_te_conversation mounika_te_narration pooja_te_conversation lavanya_te_narration')],
  'bn-IN': [v('arnab_bn_conversation amit_hi_conversational'), v('roopa_bn_conversational simran_hi_conversation')],
  'mr-IN': [v('nilesh_mr_conversation soham_mr_narration'), v('neha_mr_narration ishita_mr_conversational mrunal_mr_narration')],
  'kn-IN': [v('chetan_kn_conversation darshan_kn_customer prajwal_kn_narration'), v('hamsa_kn_narration chaitra_kn_conversation spoorthi_kn_customer')],
  'ml-IN': [v('midhun_ml_companion sreejith_ml_customer'), v('anagha_ml_companion roopa_hi_conversational')],
  'gu-IN': [v('bhavik_gu_conversation amit_hi_conversational'), v('pooja_gu_conversational simran_hi_conversation')],
  'pa-IN': [v('anand_pa_conversation jaspal_pa_banking'), v('simran_hi_conversation roopa_hi_conversational')],
  'od-IN': [v('manas_or_customer debasish_or_narration'), v('snigdha_or_customer rashmita_or_companion')],
  'en-IN': [v('deven_en_conversation dev_en_conversational rohan_en_recovery'), v('roopa_en_conversational simran_en_conversation zarina_en_conversation shalini_en_companion')],
};
/** A voice for a scene saved before its voice was dropped from the list. */
export const stillHere = (lang, speaker) => VOICES[lang].flat().includes(speaker) ? speaker : VOICES[lang][/^(rupali|suchitra)_/.test(speaker) ? 1 : 0][0];
