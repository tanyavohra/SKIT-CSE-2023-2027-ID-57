import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Briefcase, Loader2, MapPin, Sparkles } from "lucide-react";
import { getAlumniRecommendations } from "../api/recommendationsApi";
import { getHeadline, getInitials, resolveImageUrl } from "../utils/profileFields";

export default function Recommendations() {
  const [state, setState] = useState({ loading: true, error: "", people: [], matchingMethod: "" });

  useEffect(() => {
    const controller = new AbortController();
    getAlumniRecommendations(controller.signal)
      .then(({ recommendations, matchingMethod }) => setState({
        loading: false,
        error: "",
        people: recommendations,
        matchingMethod,
      }))
      .catch((error) => {
        if (controller.signal.aborted) return;
        setState({ loading: false, error: error?.response?.data?.message || "We couldn't find recommendations right now.", people: [] });
      });
    return () => controller.abort();
  }, []);

  return (
    <div className="mx-auto w-full max-w-[1000px] space-y-6 px-4 py-8 md:px-6 md:py-10">
      <div>
        <p className="flex items-center gap-2 text-sm font-semibold text-[#0051d5]"><Sparkles size={16} /> Personalized for you</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#0b1c30]">Alumni recommendations</h1>
        <p className="mt-1 text-sm text-[#45464d]">Matches are ranked using profile details and show why each alumni may be relevant.</p>
      </div>

      {!state.loading && !state.error && state.people.length > 0 && state.matchingMethod === "semantic" && (
        <p className="rounded-lg border border-[#0051d5]/15 bg-[#eff4ff] px-4 py-3 text-sm text-[#26466f]">
          AI was used for this match. Your identifying information (name, contact details, and account ID) was not sent; only career and skills profile details relevant to this analysis were used. The match score is a similarity score, not a probability.
        </p>
      )}

      {state.loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-[#45464d]" role="status"><Loader2 size={18} className="animate-spin" /> Finding matches…</div>
      ) : state.error ? (
        <div role="alert" className="rounded-xl border border-[#ba1a1a]/30 bg-[#ffdad6]/40 px-4 py-3 text-sm text-[#93000a]">{state.error}</div>
      ) : state.people.length === 0 ? (
        <div className="rounded-xl border border-[#c6c6cd]/40 bg-white p-8 text-center shadow-sm">
          <p className="font-semibold text-[#0b1c30]">No alumni profiles to recommend yet</p>
          <p className="mt-1 text-sm text-[#45464d]">Complete your profile with your branch, graduation year, skills, and location to improve your matches.</p>
          <Link to="/profile" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[#0051d5]">Update profile <ArrowRight size={15} /></Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {state.people.map((person) => {
            const user = person.userId || {};
            const image = resolveImageUrl(person.profilePicture);
            return (
              <Link key={person._id} to={`/profile/${user._id}`} className="rounded-xl border border-[#c6c6cd]/50 bg-white p-5 shadow-sm transition hover:border-[#9aa7c0] hover:shadow-md">
                <div className="flex items-start gap-4">
                  {image ? <img src={image} alt="" className="h-14 w-14 rounded-full object-cover" /> : <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#131b2e] font-semibold text-white">{getInitials(user.fullName) || "?"}</span>}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="truncate font-bold text-[#0b1c30]">{user.fullName || "Alumni"}</h2>
                      <span className="shrink-0 rounded-full bg-[#eff4ff] px-2.5 py-1 text-xs font-bold text-[#0051d5]">{person.matchScore}% match</span>
                    </div>
                    <p className="mt-1 flex items-center gap-1.5 text-sm text-[#0051d5]"><Briefcase size={14} />{getHeadline("alumni", person) || "Alumni"}</p>
                    {person.location && <p className="mt-1 flex items-center gap-1.5 text-sm text-[#45464d]"><MapPin size={14} />{person.location}</p>}
                    {(person.college || person.branch || person.graduationYear) && <p className="mt-1 text-xs text-[#45464d]">{[person.college, person.branch, person.graduationYear].filter(Boolean).join(" · ")}</p>}
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {person.matchReasons.length ? person.matchReasons.map((reason) => <span key={reason} className="rounded-full border border-[#c6c6cd]/50 px-2.5 py-1 text-xs text-[#45464d]">{reason}</span>) : <span className="text-xs text-[#747780]">Profile details are limited; add more to improve match relevance.</span>}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
