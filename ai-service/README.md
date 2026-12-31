# AI service

The FastAPI service provides career chat and semantic mentor matching.

## Configuration

Set these environment variables in the AI service deployment:

- `AI_SERVICE_TOKEN`: shared secret used by the Express backend for internal calls.
- `MATCHING_MODEL_ID`: Sentence Transformers model ID to load for mentor matching. The service does not select a model when this is unset.
- `OPENROUTER_API_KEY` and `OPENROUTER_MODEL`: career chatbot configuration.

When `MATCHING_MODEL_ID` is configured, the service downloads/loads that model during application startup and caches it in the running process. Startup completes only after the model is ready, so the first `/match` request does not need to download or initialize it. The selected model files must be downloadable by the service unless they are already in its local model cache. A model load failure is logged and causes startup to fail clearly.

## Mentor matching API

`POST /match` requires the `X-Internal-Token` header. The Express backend supplies one student profile and a list of alumni profiles. The service embeds skills, interests, branch, graduation year, location, student career goals, experience level and job preference, plus alumni mentoring interests, branch, graduation year, location, career domain, current role and years of experience. It removes alumni whose `isOpenToMentoring` value is not `true`, ranks the rest by cosine similarity, and returns the top-to-bottom list with a 0-100 cosine score and reasons for exact shared skills, interests, goals, branch, cohort and location where available.

The endpoint accepts these relevant profile fields:

- Student: `id`, `skills`, `interests`, `careerGoals`, `branch`, `graduationYear`, `location`, `experienceLevel`, `jobPreference`
- Alumni: `id`, `skills`, `interests`, `branch`, `graduationYear`, `location`, `careerDomain`, `currentRole`, `yearsOfExperience`, `isOpenToMentoring`

The score is a scaled cosine similarity, not a probability. Employer, name, and contact details are not sent to the AI matcher or included in its ranking. The local fallback uses the same profile categories, with explicit weights and exact-match/overlap scoring.
