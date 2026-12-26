/**
 * Careers a Test Sprint paper can be built for, and a small hand-authored bank
 * of career-scenario questions per career. The scenario bank is the quality
 * floor: when AI is switched off (or a custom career has no bank), the paper
 * is built from these plus the generated core-skills questions. When AI is on,
 * it writes fresh scenarios for the chosen career instead.
 */

export interface CareerOption {
  id: string;
  label: string;
  blurb: string;
}

export const CAREERS: CareerOption[] = [
  { id: 'banking', label: 'Banking & Finance', blurb: 'Graduate trainee schemes, branches, risk & ops' },
  { id: 'software', label: 'Software Developer', blurb: 'Tech firms, startups and IT departments' },
  { id: 'data', label: 'Data Analyst', blurb: 'Reporting, dashboards and business insight' },
  { id: 'accounting', label: 'Accountant & Audit', blurb: 'Finance teams, audit firms and payroll' },
  { id: 'healthcare', label: 'Nurse & Healthcare', blurb: 'Hospitals, clinics and health programmes' },
  { id: 'teaching', label: 'Teacher', blurb: 'Schools, lesson delivery and learner support' },
  { id: 'sales', label: 'Sales & Marketing', blurb: 'Field sales, business development and brand roles' },
  { id: 'hr', label: 'Human Resources', blurb: 'Recruitment, staff support and people operations' },
  { id: 'customer-service', label: 'Customer Service', blurb: 'Support centres, branches and contact teams' },
  { id: 'public-service', label: 'Civil Service & Public Sector', blurb: 'Ministries, agencies and local government' },
  { id: 'general', label: 'General / Not sure yet', blurb: 'Workplace scenarios that fit any first job' },
];

export const careerById = (id: string): CareerOption | undefined => CAREERS.find((c) => c.id === id);

export interface ScenarioSeed {
  prompt: string;
  correct: string;
  distractors: string[];
  explanation: string;
}

export const CAREER_SCENARIOS: Record<string, ScenarioSeed[]> = {
  banking: [
    {
      prompt:
        'A new customer wants to open an account, but the name on their NIN record is spelled differently from their passport. What should you do?',
      correct: 'Pause the opening and help them resolve the mismatch through the bank’s verification process first',
      distractors: [
        'Open the account anyway and advise them to fix the record later',
        'Ask them to open it at another branch where nobody will notice',
        'Correct the spelling yourself so the documents match',
      ],
      explanation: 'KYC records must match before an account opens. A name mismatch is resolved through verification channels — never edited by hand or waved through.',
    },
    {
      prompt: 'A customer deposits a large cash sum and asks you not to record the source of the funds. What is the right action?',
      correct: 'Process the transaction normally and follow the bank’s reporting and escalation process for large cash deposits',
      distractors: [
        'Agree, since the customer is a long-standing client',
        'Warn the customer that the bank will be watching them',
        'Refuse the deposit so the bank has no record of it',
      ],
      explanation: 'Large cash transactions follow anti-money-laundering reporting and escalation rules. Staff process and escalate properly — they never agree to hide records or tip customers off.',
    },
    {
      prompt: 'A colleague asks you to share a customer’s BVN so they can “help the customer faster”. What should you do?',
      correct: 'Decline and direct them to the official channels for accessing customer details',
      distractors: [
        'Share it verbally since you both work in the same branch',
        'Send it by personal WhatsApp so there is no trail',
        'Share it only if the customer is not in the branch',
      ],
      explanation: 'Customer identifiers are confidential. Access follows official, logged channels — sharing them informally, however well-meant, breaks data-protection rules.',
    },
  ],
  software: [
    {
      prompt: 'Minutes after a deployment, error reports spike and users cannot log in. What do you do first?',
      correct: 'Roll back to the last stable release (or feature-flag it off), then investigate with the team',
      distractors: [
        'Push another hurried fix straight to production',
        'Wait for the next working day to see if it settles',
        'Announce on social media that users are the problem',
      ],
      explanation: 'Restore service first, debug second. A rollback stops the damage; investigating under pressure usually makes outages longer.',
    },
    {
      prompt: 'In code review you spot a login query built by joining user input directly into a SQL string. What is the risk and the fix?',
      correct: 'SQL injection risk — rewrite it with parameterised queries',
      distractors: [
        'No risk if the team is trusted — leave it as is',
        'It only slows the query down — add an index',
        'Rename the variable so the query looks cleaner',
      ],
      explanation: 'Directly concatenated input lets attackers alter the query (SQL injection). Parameterised queries keep data and commands separate.',
    },
    {
      prompt: 'Your manager wants a feature shipped in 2 days; your honest estimate is 5, and testing alone needs 2. What do you do?',
      correct: 'Say so early with the breakdown, and propose a smaller first release that fits the deadline',
      distractors: [
        'Agree to 2 days and quietly skip testing',
        'Agree, then blame the deadline when it slips',
        'Refuse to estimate anything at all',
      ],
      explanation: 'Early, honest estimates with options protect the deadline and trust. Silent agreement just moves the failure to launch day.',
    },
  ],
  data: [
    {
      prompt: 'Your sales dashboard total disagrees with Finance’s figure by 12%. What do you check first?',
      correct: 'Definitions, filters and data freshness on both sides before presenting either number',
      distractors: [
        'Publish yours anyway — dashboards are usually right',
        'Average the two figures and move on',
        'Ask Finance to adjust theirs to match yours',
      ],
      explanation: 'Most mismatches are definition or timing differences (which statuses count, which timezone, stale extracts). Reconcile the logic before arguing about the number.',
    },
    {
      prompt: 'A stakeholder shows a chart where ice-cream sales rise with sunburn cases and concludes ice cream causes sunburn. How do you respond?',
      correct: 'Explain that both rise on hot days — correlation is not causation — and suggest a proper test if the question matters',
      distractors: [
        'Agree, the chart clearly proves the link',
        'Ban ice-cream sales on sunny days',
        'Redraw the chart until the link disappears',
      ],
      explanation: 'A hidden third factor (hot weather) drives both. Good analysis names confounders instead of dressing correlation up as cause.',
    },
    {
      prompt: 'Eight percent of survey responses are missing their age field, mostly from older respondents. What do you do?',
      correct: 'Investigate the pattern, document the assumption you choose, and flag the bias risk in your findings',
      distractors: [
        'Delete those responses silently and say nothing',
        'Fill every missing age with the average age',
        'Invent ages that make the totals look complete',
      ],
      explanation: 'Missing data that is not random can bias results. The professional move is to investigate, choose a defensible handling, and disclose it.',
    },
  ],
  accounting: [
    {
      prompt: 'A vendor invoice for ₦850,000 arrives with no purchase order and no delivery note. Payment is due tomorrow. What do you do?',
      correct: 'Hold payment until the order and delivery are verified and properly approved',
      distractors: [
        'Pay it — the vendor is a regular supplier',
        'Pay half now and query the rest later',
        'Backdate a purchase order so the file looks complete',
      ],
      explanation: 'Payment follows verification: order, delivery and approval. Backdating documents falsifies the audit trail.',
    },
    {
      prompt: 'An invoice shows ₦200,000 before VAT charged at 7.5%. How much VAT is due?',
      correct: '₦15,000',
      distractors: ['₦7,500', '₦20,000', '₦32,500'],
      explanation: '7.5% of ₦200,000 is ₦15,000 (200,000 × 0.075). The invoice total becomes ₦215,000.',
    },
    {
      prompt: 'At month-end the bank reconciliation is out by ₦42,300 and the deadline is today. What do you do?',
      correct: 'List the reconciling items, investigate the difference, and report what is explained and what remains open',
      distractors: [
        'Post a journal to “adjust” the difference away',
        'Change last month’s figures until it agrees',
        'Leave the reconciliation unsigned and hope it clears',
      ],
      explanation: 'A reconciliation explains differences; it never hides them. Unexplained items get investigated and reported, not journalled away.',
    },
  ],
  healthcare: [
    {
      prompt: 'On a ward round you find a patient breathing fast, oxygen saturation falling and newly confused. What do you do first?',
      correct: 'Assess airway, breathing and circulation, give immediate support within your scope, and escalate urgently',
      distractors: [
        'Finish the round and mention it at handover',
        'Offer the patient some water and reassess in an hour',
        'Ask the family to keep the patient calm',
      ],
      explanation: 'Deterioration is recognised and escalated immediately — ABC first, help called early. Waiting for handover loses the window to act.',
    },
    {
      prompt: 'You are about to push a high-alert medication you have not given before. The prescription looks correct. What is safest?',
      correct: 'Double-check the dose, route and patient identity against the prescription — with an independent second check if policy requires it',
      distractors: [
        'Give it quickly before the ward gets busy',
        'Halve the dose to be safe',
        'Ask another patient to confirm it looks right',
      ],
      explanation: 'High-alert medicines get independent double-checks. Verifying dose, route, timing and patient identity prevents the errors that harm.',
    },
    {
      prompt: 'A patient’s relative calls the ward asking for the patient’s test results. What should you do?',
      correct: 'Verify the caller’s identity and the patient’s consent before sharing any result',
      distractors: [
        'Read the results — family has a right to know',
        'Share them if the relative sounds genuinely concerned',
        'Post the results to the relative’s phone number',
      ],
      explanation: 'Results are confidential. Identity and consent are verified first; concern alone is not authorisation.',
    },
  ],
  teaching: [
    {
      prompt: 'One learner disrupts every lesson this term, though their work is fine when calm. What is your first step?',
      correct: 'Observe when it happens and why, then agree a support plan with the learner (and guardian where needed)',
      distractors: [
        'Move them to the corridor for every lesson',
        'Send them home until they promise to behave',
        'Complain about the learner to the whole class',
      ],
      explanation: 'Behaviour is communication. Pattern-spotting first — antecedents, unmet needs — leads to a plan; punishment alone rarely changes it.',
    },
    {
      prompt: 'Your class reads at five very different levels, but there is only one shared textbook chapter. What do you do?',
      correct: 'Tier the work: same learning goal, with texts and tasks pitched at different levels',
      distractors: [
        'Teach to the middle and let the others copy notes',
        'Give the strongest readers extra chapters to finish alone',
        'Slow the whole class down to the lowest level',
      ],
      explanation: 'One goal, multiple entry points: shorter extracts, glossaries and stretch questions let every learner progress on the same topic.',
    },
    {
      prompt: 'You suspect a candidate used a phone during the exam. What is the right action?',
      correct: 'Secure the evidence, follow the exam body’s malpractice procedure, and record exactly what you observed',
      distractors: [
        'Seize the phone and announce the result yourself',
        'Ignore it if the candidate is otherwise strong',
        'Fail them on the spot in front of the hall',
      ],
      explanation: 'Malpractice follows due process: evidence secured, observations recorded, the exam body’s procedure followed. Public instant verdicts cause disputes and injustice.',
    },
  ],
  sales: [
    {
      prompt: 'A prospect says your product is “too expensive” in the first call. What do you do?',
      correct: 'Ask what budget and outcome they had in mind, then tie price to the value and cost of doing nothing',
      distractors: [
        'Drop your price by 30% immediately',
        'Argue that every competitor is worse',
        'End the call — they were never serious',
      ],
      explanation: '“Too expensive” usually means “not yet convinced of value” or “wrong budget fit”. Diagnosis first; discounting first just trains buyers to haggle.',
    },
    {
      prompt: 'A warm lead has not replied in nine days after a good demo. What is the best next step?',
      correct: 'Send one short, useful follow-up tied to their stated problem — then a final polite close-the-loop message if silence continues',
      distractors: [
        'Message them every day until they answer',
        'Assume they bought elsewhere and delete the lead',
        'Forward their details to three competitors by mistake',
      ],
      explanation: 'A value reminder and a graceful close-out respect the buyer and keep the door open. Daily chasing burns goodwill and reputation.',
    },
    {
      prompt: 'Your prospect asks if the product integrates with a system it does not yet support. What do you say?',
      correct: 'Be straight that it is not supported today, explain the honest workaround or roadmap, and set expectations in writing',
      distractors: [
        'Say yes — closing the deal matters more',
        'Promise it will be ready next week with no basis',
        'Blame the other system for the limitation',
      ],
      explanation: 'Overselling wins signatures and loses renewals, trust and referrals. Honest limits, clearly set, still close plenty of deals.',
    },
  ],
  hr: [
    {
      prompt: 'A strong candidate is repeatedly late to interview stages. How should HR handle it?',
      correct: 'Note it factually, ask once about constraints, and apply the same standard to every candidate',
      distractors: [
        'Reject them silently at the first lateness',
        'Ignore lateness entirely so nobody is disadvantaged',
        'Tell other candidates why this one is struggling',
      ],
      explanation: 'Consistency is fairness: one respectful enquiry, factual notes, same bar for everyone — and candidate information stays confidential.',
    },
    {
      prompt: 'An employee reports harassment by their supervisor and asks you to keep it between you two. What do you do?',
      correct: 'Thank them, explain you must follow the reporting/investigation process, and protect confidentiality within that process',
      distractors: [
        'Promise absolute secrecy and take no action',
        'Confront the supervisor immediately with the accusation',
        'Advise them to handle it between themselves',
      ],
      explanation: 'You cannot promise secrecy that blocks action. The safe path is a confidential, proper investigation under policy — which the employee is told upfront.',
    },
    {
      prompt: 'The best candidate expects 20% above your approved salary band. What do you do?',
      correct: 'Take the case for a band exception through approval with market evidence — and make no promise you cannot keep',
      distractors: [
        'Promise the amount verbally to stop them leaving',
        'Offer it and adjust the band quietly afterwards',
        'Reject them automatically without checking',
      ],
      explanation: 'Exceptions go through approval with evidence (market data, scarcity, impact). Unauthorised promises become disputes and payroll problems.',
    },
  ],
  'customer-service': [
    {
      prompt: 'A customer is angry about a wrong debit they spotted this morning. What is your first response?',
      correct: 'Empathise, verify the transaction with them, and own the resolution timeline with a reference number',
      distractors: [
        'Tell them to come back tomorrow when it is calmer',
        'Explain loudly that the system is never wrong',
        'Blame the customer for misreading their statement',
      ],
      explanation: 'A calm apology, verification and a concrete timeline defuse anger. The customer needs to know it is owned, tracked and will be resolved.',
    },
    {
      prompt: 'A customer requests a refund outside the policy window, but the product clearly failed. What do you do?',
      correct: 'Acknowledge the failure, explain the policy honestly, and escalate for an exception within your authority',
      distractors: [
        'Refuse flatly and quote the policy word for word',
        'Refund immediately from your own pocket',
        'Promise a refund and process nothing',
      ],
      explanation: 'Policy guides, judgement applies. A proven product failure is escalated for an exception — neither a flat refusal nor a rule-breaking favour.',
    },
    {
      prompt: 'The service system goes down with a long queue forming. What should you communicate first?',
      correct: 'Tell the queue honestly what has happened, expected wait, and any manual workaround available',
      distractors: [
        'Say nothing and hope people leave quietly',
        'Assure everyone it will be fixed in five minutes',
        'Close the doors until the system returns',
      ],
      explanation: 'People tolerate delays far better than silence and false promises. Honest updates plus a workaround keep trust intact.',
    },
  ],
  'public-service': [
    {
      prompt: 'A citizen arrives missing a required document for their application. What do you do?',
      correct: 'Explain clearly what is required and where to get it, and check whether any part can proceed meanwhile',
      distractors: [
        'Turn them away without explaining what is missing',
        'Accept the incomplete file and hide the gap',
        'Offer to “arrange” the document for a fee',
      ],
      explanation: 'Clear guidance prevents repeat visits and corruption. Incomplete files are neither waved through nor used as leverage.',
    },
    {
      prompt: 'A supplier pressures you to skip a procurement step “to save time”. What is the right response?',
      correct: 'Keep the process intact, record the request through proper channels, and escalate if pressure continues',
      distractors: [
        'Skip the step this once to keep the supplier happy',
        'Take the supplier’s word that the quality is fine',
        'Ask the supplier for a favour in return',
      ],
      explanation: 'Procurement steps exist to protect public money and fairness. Skipping under pressure is how scandals start; documenting and escalating protects you and the public.',
    },
    {
      prompt: 'An urgent file reaches you without a required approval signature. The applicant is waiting. What do you do?',
      correct: 'Return it promptly for the missing approval, explaining exactly what is needed and to whom',
      distractors: [
        'Sign on the approver’s behalf to save time',
        'Keep the file on your desk until it is forgotten',
        'Process it anyway since it is urgent',
      ],
      explanation: 'Approvals are controls, not decoration. Fast, clear routing back for the signature serves the citizen better than a processed-but-invalid file.',
    },
  ],
  general: [
    {
      prompt: 'You have three urgent tasks and time for one this morning. How do you choose?',
      correct: 'Pick by deadline and consequence — what is due soonest and costliest if late — and tell the others when theirs will be done',
      distractors: [
        'Do whichever task you enjoy most first',
        'Start all three and finish none properly',
        'Wait for someone to tell you which matters',
      ],
      explanation: 'Prioritise by deadline × impact, then communicate the queue. Visible triage beats silent multitasking.',
    },
    {
      prompt: 'A colleague confides a personal problem that is affecting their work and asks you to keep it secret. What do you do?',
      correct: 'Listen supportively, keep confidences that are theirs to keep, and point them to proper support if the problem affects duties',
      distractors: [
        'Share it with the team so they understand',
        'Promise to carry their workload indefinitely',
        'Report the details to a manager immediately',
      ],
      explanation: 'Support first, gossip never. Where work or safety is affected, the route is proper support channels — with the colleague’s knowledge.',
    },
    {
      prompt: 'Your manager asks you to present numbers you know are outdated. What do you do?',
      correct: 'Flag it privately before the meeting with the updated figures, so the presentation is accurate',
      distractors: [
        'Present them as asked and stay silent',
        'Correct your manager loudly in the meeting',
        'Refuse to attend the meeting',
      ],
      explanation: 'Private, early correction protects the manager, the team and the decision. Public ambush protects nobody.',
    },
  ],
};

/**
 * Second wave of the on-device scenario bank (two more per career). With the
 * first wave in CAREER_SCENARIOS, each career has five local scenarios —
 * enough for a full career-specific paper plus a fresh second one before
 * generated items top up any exhausted slots (seen questions never repeat).
 */
const EXTRA_SCENARIOS: Record<string, ScenarioSeed[]> = {
  banking: [
    {
      prompt: 'A customer says their account was debited for a POS payment that failed. What is the right first move?',
      correct: 'Verify the transaction in the system, apologise for the failed payment, and start a reversal with a reference number',
      distractors: [
        'Ask the customer to come back next week and check then',
        'Debit the account again so the figures balance',
        'Tell the customer failed payments are their own problem',
      ],
      explanation: 'Verify first, then apologise and reverse through the proper channel with a trackable reference — the customer should never chase blindly.',
    },
    {
      prompt: 'An ATM dispensed less cash than the amount debited. What do you do?',
      correct: 'Log the incident, check the machine’s dispense records, and credit the verified shortfall to the customer',
      distractors: [
        'Tell the customer the machine is always correct',
        'Give them cash from today’s branch float informally',
        'Wait until month-end reconciliation to mention it',
      ],
      explanation: 'ATM incidents are settled from machine logs, not arguments. Log it, verify it, credit what is proven.',
    },
  ],
  software: [
    {
      prompt: 'Users report the live app is broken after today’s release. What is your first move?',
      correct: 'Reproduce the fault, assess impact, and roll back or hotfix while keeping users updated',
      distractors: [
        'Wait until Monday’s stand-up to raise it',
        'Blame QA and leave the release running',
        'Rewrite the whole module over the weekend',
      ],
      explanation: 'Production faults are contained first — reproduce, roll back or patch, communicate — then fix properly with tests.',
    },
    {
      prompt: 'A teammate’s merge has broken the build for everyone. What do you do?',
      correct: 'Check the CI failure with them, revert or fix forward quickly, and agree a guard so it cannot recur silently',
      distractors: [
        'Leave it — the team will sort itself out eventually',
        'Push another large change on top without looking',
        'Report them to management before speaking to them',
      ],
      explanation: 'Unbreak the build fast and together; the follow-up is about process (checks before merge), not blame.',
    },
  ],
  data: [
    {
      prompt: 'Your dashboard revenue does not match the finance report. What do you do before sharing?',
      correct: 'Reconcile definitions and data sources with finance until both figures agree or the difference is explained',
      distractors: [
        'Share the dashboard anyway — close enough',
        'Average the two numbers so nobody argues',
        'Delete the dashboard to avoid the conversation',
      ],
      explanation: 'Conflicting numbers destroy trust. Reconcile source and definition first; unexplained gaps stay flagged, not published.',
    },
    {
      prompt: 'A manager wants a chart that makes a small dip look like a collapse. What do you do?',
      correct: 'Chart the accurate trend with a sensible scale and note the context behind the small change',
      distractors: [
        'Stretch the axis to dramatise the dip as asked',
        'Refuse to produce any chart at all',
        'Add a second, hidden dataset to confuse viewers',
      ],
      explanation: 'Honest scales and honest context. A misleading chart may please today’s meeting and mislead every decision after it.',
    },
  ],
  accounting: [
    {
      prompt: 'An expense claim has no receipt attached. What is the correct handling?',
      correct: 'Hold the claim and ask for the vendor’s duplicate receipt, or process it only as policy allows without one',
      distractors: [
        'Pay it anyway to keep the claimant happy',
        'Create a receipt yourself to match the claim',
        'Deduct the amount from the claimant’s salary',
      ],
      explanation: 'No evidence, no payment — that is the control. Recover proper evidence or follow the low-value exception policy.',
    },
    {
      prompt: 'Staff flag that overtime in this month’s payroll looks wrong. What do you do?',
      correct: 'Verify timesheets against policy, correct the error in the next run, and explain the adjustment to affected staff',
      distractors: [
        'Ignore it — payroll is already submitted',
        'Change figures quietly without telling anyone',
        'Tell staff to sort it out among themselves',
      ],
      explanation: 'Payroll errors are verified, corrected transparently and explained. Quiet fixes breed distrust next month.',
    },
  ],
  healthcare: [
    {
      prompt: 'A drug chart is unclear about a patient’s allergy status. What do you do before administering?',
      correct: 'Stop and verify the allergy record directly with the patient and chart before giving anything',
      distractors: [
        'Give half the dose to be safe',
        'Ask a visiting relative what they think',
        'Administer and document afterwards',
      ],
      explanation: 'Allergy uncertainty is a hard stop: verify from the record and the patient, every time, before any dose.',
    },
    {
      prompt: 'A crowded clinic queue is disrupted by a walk-in emergency. What do you do?',
      correct: 'Triage the emergency first while a colleague informs the queue, then restore the order',
      distractors: [
        'Make the emergency join the back of the queue',
        'Shout at the family to restore calm',
        'Close the clinic door until things settle',
      ],
      explanation: 'Triage is clinical priority, not queue position — and an informed queue stays far calmer than a surprised one.',
    },
  ],
  teaching: [
    {
      prompt: 'One learner’s results show a whole topic was widely failed. What do you do next lesson?',
      correct: 'Reteach the concept with a different approach and check understanding before moving on',
      distractors: [
        'Blame the class and skip the topic',
        'Repeat the same lesson, simply louder',
        'Move to the next topic to stay on schedule',
      ],
      explanation: 'A widely missed topic is a teaching signal, not a learner flaw. Change the approach and re-check understanding.',
    },
    {
      prompt: 'A learner keeps disrupting class. What is the most effective first step?',
      correct: 'Speak privately, understand what is driving the behaviour, and agree a clear plan with support',
      distractors: [
        'Send them out of every lesson permanently',
        'Punish the whole class for one learner',
        'Ignore it and hope term ends soon',
      ],
      explanation: 'Behaviour improves when its cause is understood and expectations are agreed privately — public battles rarely teach anything.',
    },
  ],
  sales: [
    {
      prompt: 'A prospect says a competitor is cheaper. What is your best response?',
      correct: 'Ask what matters most to them and show how your offer wins on those priorities, honestly compared',
      distractors: [
        'Run down the competitor’s product aggressively',
        'Slash your price immediately without checking',
        'Promise features your product does not have',
      ],
      explanation: 'Price objections are usually priority questions in disguise. Diagnose, then compare honestly on what they value.',
    },
    {
      prompt: 'A warm prospect stops replying after your demo. What do you do?',
      correct: 'Send one polite follow-up with a relevant proof point and a clear, low-effort next step',
      distractors: [
        'Message them every day until they answer',
        'Complain to their boss about being ignored',
        'Delete the lead the same day',
      ],
      explanation: 'One useful, respectful nudge beats ten desperate ones — and keeps the door open when timing changes.',
    },
  ],
  hr: [
    {
      prompt: 'A final-stage candidate asks for the salary range. What do you do?',
      correct: 'Share the approved range for the role and explain the next steps and timeline clearly',
      distractors: [
        'Refuse to share anything until they accept',
        'Invent a higher range to keep them interested',
        'Ask them to name a figure first and negotiate down',
      ],
      explanation: 'Candidates decide with real information. Share the approved band and the process — surprises at offer stage lose good hires.',
    },
    {
      prompt: 'Two team members are in quiet conflict. What is HR’s best first step?',
      correct: 'Listen to each privately, focus on work impact, and agree a concrete way forward for both',
      distractors: [
        'Take sides based on who complained first',
        'Announce a team warning without details',
        'Tell them to resolve it without involving anyone',
      ],
      explanation: 'Private listening, work-impact focus, agreed next steps — that sequence resolves conflicts before they become grievances.',
    },
  ],
  'customer-service': [
    {
      prompt: 'A customer is shouting on the phone about a failed delivery. What do you do first?',
      correct: 'Acknowledge their frustration, summarise the issue back, and give concrete next steps with a timeframe',
      distractors: [
        'Raise your voice to match theirs',
        'Put them on hold and hope they hang up',
        'Transfer them without explaining to anyone',
      ],
      explanation: 'People calm down when they feel heard and see a plan. Acknowledge, summarise, act — in that order.',
    },
    {
      prompt: 'A request falls outside what policy allows you to do. What is the right response?',
      correct: 'Explain the constraint empathetically and offer the nearest allowed alternative or escalation path',
      distractors: [
        'Break the policy quietly this once',
        'Say a flat no and end the conversation',
        'Blame head office by name to avoid the awkwardness',
      ],
      explanation: 'A clear no with a real alternative respects both the customer and the policy. Empathy is not the same as exceptions.',
    },
  ],
  'public-service': [
    {
      prompt: 'A citizen offers money to skip the queue for a quick approval. What do you do?',
      correct: 'Politely decline and explain the fair process and official channels available to everyone',
      distractors: [
        'Accept it as a small facilitation fee',
        'Send them to another office at random',
        'Ignore them and let them keep waiting',
      ],
      explanation: 'Public office means equal process. Decline clearly, kindly, and point to the legitimate route — every time.',
    },
    {
      prompt: 'A file reaches your desk missing documents needed for approval. What do you do?',
      correct: 'Record what is missing and return the file with a checklist so it can be completed properly',
      distractors: [
        'Sign it off anyway to keep things moving',
        'Hide the file so nobody asks questions',
        'Ask the applicant for an informal payment to help',
      ],
      explanation: 'Incomplete files approved today become audit findings tomorrow. Document the gap and return it properly.',
    },
  ],
  general: [
    {
      prompt: 'Your deadline is slipping because a teammate’s part is late. What do you do?',
      correct: 'Flag it early to your supervisor with what is affected and your recovery plan',
      distractors: [
        'Hide the delay until the deadline passes',
        'Name and shame the teammate in the group chat',
        'Quietly submit incomplete work',
      ],
      explanation: 'Early flags get help; late surprises get blame. Surface the risk with a plan while options still exist.',
    },
    {
      prompt: 'You are given a task well outside what you know. What is the professional move?',
      correct: 'Clarify expectations, ask for guidance or training, and break the task into manageable steps',
      distractors: [
        'Pretend it is done and hope nobody checks',
        'Avoid the task until someone notices',
        'Copy a colleague’s work as your own',
      ],
      explanation: 'Asking early is competence, not weakness. Clarify, get support, then work the steps visibly.',
    },
  ],
};

export const scenariosFor = (careerId: string): ScenarioSeed[] => [
  ...(CAREER_SCENARIOS[careerId] ?? []),
  ...(EXTRA_SCENARIOS[careerId] ?? []),
];
