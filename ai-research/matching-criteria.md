# AI Matching Criteria

## Embedding matcher

The AI service ranks open-to-mentoring alumni by cosine similarity between sentence-transformer profile embeddings. The model is selected through the `MATCHING_MODEL_ID` environment variable. The service does not silently choose a model when the variable is absent.

The embedding text uses matching-related fields currently collected in the profile editor:

- Student: skills, interests, experience level, and job preference (the available career preference field; there is no dedicated goals field).
- Alumni: skills, mentoring interests/areas they can help with, career domain, and current role.

Branch, graduation year, and location are not embedding inputs. Alumni are eligible only when `isOpenToMentoring` is explicitly `true`. Similarity is multiplied by 100, rounded, and clamped to 0–100 for the existing recommendations UI. This is a cosine similarity score, not a probability. Match reasons list exact shared skills and interests; the reasons do not affect ranking.

## Integration and fallback

The authenticated Express recommendations route sends the current student's relevant fields and the alumni pool to the internal FastAPI `/match` endpoint. The AI service is protected by the shared `AI_SERVICE_TOKEN`. The response keeps the existing `recommendations` shape and includes `matchScore` and `matchReasons` for the current frontend.

If the model is not configured or the AI service call fails, the backend falls back to its existing structured scorer over branch, graduation-year proximity, skills overlap, and same-city location. The fallback also excludes alumni who are not explicitly open to mentoring.

## Research scenarios

The sample profiles and use cases in this directory remain the basis for checking rank order, missing optional fields, unavailable alumni, and batch performance. Semantic scores are model-dependent and should be evaluated by ranking and relevance, rather than expecting the old hand-authored point totals to match exactly.
