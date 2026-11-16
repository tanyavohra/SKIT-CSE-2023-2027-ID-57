# AI service

The FastAPI service provides career chat and semantic mentor matching.

## Configuration

Set these environment variables in the AI service deployment:

- `AI_SERVICE_TOKEN`: shared secret used by the Express backend for internal calls.
- `MATCHING_MODEL_ID`: Hugging Face/Sentence Transformers model ID to load for mentor matching. The service does not select a model when this is unset.
- `OPENROUTER_API_KEY` and `OPENROUTER_MODEL`: career chatbot configuration.

The matching model loads on the first `/match` request and is cached in the running process. The selected model files must be downloadable by the service unless they are already in its Hugging Face cache.

## Mentor matching API

`POST /match` requires the `X-Internal-Token` header. The Express backend supplies one student profile and a list of alumni profiles. The service embeds skills, interests, student experience level and job preference, and alumni career domain and current role. It removes alumni whose `isOpenToMentoring` value is not `true`, ranks the rest by cosine similarity, and returns the top-to-bottom list with a 0-100 cosine score and exact shared skill/interest reasons.

The endpoint accepts these relevant profile fields:

- Student: `id`, `skills`, `interests`, `experienceLevel`, `jobPreference`
- Alumni: `id`, `skills`, `interests`, `careerDomain`, `currentRole`, `isOpenToMentoring`

The score is a scaled cosine similarity, not a probability. Branch, graduation year, location, employer, name, and contact details are not sent to the AI matcher or included in its ranking.
