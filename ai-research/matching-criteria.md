# AI Matching Criteria

## Embedding matcher

The AI service ranks open-to-mentoring alumni by cosine similarity between sentence-transformer profile embeddings. The model is selected through the `MATCHING_MODEL_ID` environment variable. The service does not silently choose a model when the variable is absent.

The embedding text uses the matching-related fields currently collected in the profile editor:

- Student: skills, interests, career goals, branch, graduation year, preferred location, experience level, and job preference.
- Alumni: skills, mentoring interests/areas they can help with, branch, graduation year, location, career domain, current role, and years of experience.

Alumni are eligible only when `isOpenToMentoring` is explicitly `true`. Similarity is multiplied by 100, rounded, and clamped to 0–100 for the existing recommendations UI. This is a cosine similarity score, not a probability. Match reasons report exact shared skills, interests, goals, branch, cohort, and location; reasons do not affect the semantic ranking.

## Integration and fallback

The authenticated Express recommendations route sends the current student's relevant fields and the alumni pool to the internal FastAPI `/match` endpoint. The AI service is protected by the shared `AI_SERVICE_TOKEN`. The response keeps the existing `recommendations` shape and includes `matchScore` and `matchReasons` for the current frontend.

If the model is not configured or the AI service call fails, the backend falls back to a structured scorer over the same profile categories: branch, graduation-year proximity, location, skills, interests, career goals, job preference, and alumni career domain, role, and experience. The fallback also excludes alumni who are not explicitly open to mentoring. Scores can differ because one ranker uses semantic similarity and the other uses explicit weighted overlap, but neither omits these profile signals.

## Research scenarios

The sample profiles and use cases in this directory remain the basis for checking rank order, missing optional fields, unavailable alumni, and batch performance. Semantic scores are model-dependent and should be evaluated by ranking and relevance, rather than expecting the old hand-authored point totals to match exactly.
