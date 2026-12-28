// Languages with both a cast and an ear, and who can be cast in each. Used by the pages and by the server.
export const LANGS = {
  'hi-IN': ['Hindi', 'हिन्दी'], 'ta-IN': ['Tamil', 'தமிழ்'], 'te-IN': ['Telugu', 'తెలుగు'], 'bn-IN': ['Bengali', 'বাংলা'],
  'mr-IN': ['Marathi', 'मराठी'], 'kn-IN': ['Kannada', 'ಕನ್ನಡ'], 'ml-IN': ['Malayalam', 'മലയാളം'], 'gu-IN': ['Gujarati', 'ગુજરાતી'],
  'pa-IN': ['Punjabi', 'ਪੰਜਾਬੀ'], 'od-IN': ['Odia', 'ଓଡ଼ିଆ'], 'en-IN': ['English', 'English'],
};
const v = (s) => s.split(' ');
// [men, women], best first. Languages with few voices borrow Hindi speakers, who can read them.
export const VOICES = {
  'hi-IN': [v('amit_hi_conversational kabir_hi_conversational rahul_hi_conversational sumit_hi_conversational ashok_hi_character'), v('kavya_hi_conversational simran_hi_conversation roopa_hi_conversational shreya_hi_conversational ritu_hi_conversation')],
  'ta-IN': [v('vijay_ta_narration arun_ta_customer gokul_ta_narration'), v('nila_ta_customer meenakshi_ta_narration thenmozhi_ta_customer')],
  'te-IN': [v('raviteja_te_narration tarun_te_narration srinath_te_customer'), v('kavitha_te_conversation mounika_te_narration pooja_te_conversation lavanya_te_narration')],
  'bn-IN': [v('arnab_bn_conversation bimal_bn_suspense amit_hi_conversational'), v('roopa_bn_conversational simran_hi_conversation')],
  'mr-IN': [v('nilesh_mr_conversation soham_mr_narration mukul_mr_stories'), v('ishita_mr_conversational neha_mr_narration rupali_mr_stories')],
  'kn-IN': [v('chetan_kn_conversation prajwal_kn_narration darshan_kn_customer'), v('chaitra_kn_conversation suchitra_kn_narration hamsa_kn_narration')],
  'ml-IN': [v('midhun_ml_companion sreejith_ml_customer'), v('anagha_ml_companion roopa_hi_conversational')],
  'gu-IN': [v('bhavik_gu_conversation amit_hi_conversational'), v('pooja_gu_conversational simran_hi_conversation')],
  'pa-IN': [v('anand_pa_conversation jaspal_pa_banking'), v('simran_hi_conversation roopa_hi_conversational')],
  'od-IN': [v('manas_or_customer debasish_or_narration'), v('snigdha_or_customer rashmita_or_companion')],
  'en-IN': [v('dev_en_conversational deven_en_conversation rohan_en_recovery varun_en_ads'), v('roopa_en_conversational simran_en_conversation zarina_en_conversation shalini_en_companion')],
};
