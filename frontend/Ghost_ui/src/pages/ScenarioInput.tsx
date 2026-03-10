import React, { useEffect, useMemo, useState } from 'react';

export interface ScenarioFormData {
	event_type: string;
	severity: Severity;
	delay_hours: number;
	tier: Tier;
	ltv_score: number;
	tenure_months: number;
	communication_preference: string;
	phone_number?: string;
	customer_name?: string;
	customer_email?: string;
	order_id?: string;
	past_issues: number;
	template_name: string;
}

interface ScenarioInputProps {
	onProcessScenario: (scenarioData: ScenarioFormData) => void;
	initialScenarioId?: number | null;
}

type Severity = 'low' | 'medium' | 'high';
type Tier = 'Bronze' | 'Silver' | 'Gold' | 'Platinum';

interface ScenarioTemplate {
	id: number;
	name: string;
	description: string;
	defaults: ScenarioFormData;
	constraints?: {
		event_type?: { options?: string[] };
		severity?: { options?: Severity[] };
		tier?: { options?: Tier[] };
		communication_preference?: { options?: string[] };
	};
}

const API_BASE = 'http://localhost:5001/api';
const AUTH_TOKEN = 'mock-token-for-demo';

const defaultForm: ScenarioFormData = {
	event_type: 'delay',
	severity: 'medium',
	delay_hours: 12,
	tier: 'Silver',
	ltv_score: 5000,
	tenure_months: 6,
	communication_preference: 'message',
	phone_number: '+917418838282',
	customer_name: 'Harsith S',
	customer_email: '23z116@psgitech.ac.in',
	order_id: 'ORD-0001',
	past_issues: 1,
	template_name: 'custom'
};

const ScenarioInput: React.FC<ScenarioInputProps> = ({ onProcessScenario, initialScenarioId = null }) => {
	const [templates, setTemplates] = useState<ScenarioTemplate[]>([]);
	const [selectedTemplateId, setSelectedTemplateId] = useState<number | ''>('');
	const [formData, setFormData] = useState<ScenarioFormData>(defaultForm);
	const [loadingTemplates, setLoadingTemplates] = useState(false);
	const [submitting, setSubmitting] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [success, setSuccess] = useState<string | null>(null);

	useEffect(() => {
		const loadTemplates = async () => {
			setLoadingTemplates(true);
			setError(null);

			try {
				const response = await fetch(`${API_BASE}/scenarios/templates`, {
					headers: {
						Authorization: `Bearer ${AUTH_TOKEN}`,
						'Content-Type': 'application/json'
					}
				});

				if (!response.ok) {
					throw new Error('Failed to load scenario templates');
				}

				const data = await response.json();
				const loadedTemplates: ScenarioTemplate[] = data.templates || [];
				setTemplates(loadedTemplates);

				if (loadedTemplates.length > 0) {
					const initialTemplate = loadedTemplates.find((template) => template.id === initialScenarioId) || loadedTemplates[0];
					setSelectedTemplateId(initialTemplate.id);

					const communicationOptions = initialTemplate.constraints?.communication_preference?.options || [];
					const autoCommunication = communicationOptions[0] || initialTemplate.defaults.communication_preference || 'message';

					setFormData({
						...defaultForm,
						...initialTemplate.defaults,
						communication_preference: autoCommunication,
						template_name: initialTemplate.name
					});
				}
			} catch (loadError) {
				setError(loadError instanceof Error ? loadError.message : 'Unable to load templates');
			} finally {
				setLoadingTemplates(false);
			}
		};

		loadTemplates();
	}, [initialScenarioId]);

	const selectedTemplate = useMemo(
		() => templates.find((template) => template.id === selectedTemplateId),
		[templates, selectedTemplateId]
	);

	const eventTypeOptions = selectedTemplate?.constraints?.event_type?.options || ['delay', 'damage', 'misroute', 'complaint', 'engagement_drop'];
	const communicationOptions = selectedTemplate?.constraints?.communication_preference?.options || ['message'];

	const handleTemplateChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
		const nextId = Number(event.target.value);
		setSelectedTemplateId(nextId);
		setError(null);
		setSuccess(null);

		const template = templates.find((item) => item.id === nextId);
		if (!template) {
			return;
		}

		const nextCommunication = template.constraints?.communication_preference?.options?.[0]
			|| template.defaults.communication_preference
			|| 'message';

		setFormData({
			...defaultForm,
			...template.defaults,
			communication_preference: nextCommunication,
			template_name: template.name
		});
	};

	const updateField = <K extends keyof ScenarioFormData>(key: K, value: ScenarioFormData[K]) => {
		setFormData((prev) => ({ ...prev, [key]: value }));
	};

	const handleSubmit = (event: React.FormEvent) => {
		event.preventDefault();
		setSubmitting(true);
		setError(null);
		setSuccess('Starting pipeline and live terminal logs...');
		onProcessScenario(formData);
		setSubmitting(false);
	};

	return (
		<main className="relative z-10 px-6 md:px-8 py-10 max-w-6xl mx-auto w-full overflow-y-auto">
			<div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 md:p-8">
				<h2 className="text-2xl font-bold text-slate-900 mb-2">Scenario Builder</h2>
				<p className="text-slate-600 mb-6">
					Select a standard scenario to auto-fill required values, update inputs, and continue through the decision pipeline.
				</p>

				<form onSubmit={handleSubmit} className="space-y-5">
					<div>
						<label className="block text-sm font-semibold text-slate-700 mb-2">Scenario Template</label>
						<select
							value={selectedTemplateId}
							onChange={handleTemplateChange}
							disabled={loadingTemplates || templates.length === 0}
							className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#008FD3]/40"
						>
							{templates.map((template) => (
								<option key={template.id} value={template.id}>
									{template.name}
								</option>
							))}
						</select>
						{selectedTemplate?.description && <p className="text-xs text-slate-500 mt-2">{selectedTemplate.description}</p>}
					</div>

					<div className="grid grid-cols-1 md:grid-cols-2 gap-6">
						<div className="min-w-0">
							<label className="block text-sm font-semibold text-slate-700 mb-2">Event Type</label>
							<select
								value={formData.event_type}
								onChange={(event) => updateField('event_type', event.target.value)}
								className="w-full border border-slate-300 rounded-lg px-3 py-2"
							>
								{eventTypeOptions.map((option) => (
									<option key={option} value={option}>
										{option}
									</option>
								))}
							</select>
						</div>

						<div className="min-w-0">
							<label className="block text-sm font-semibold text-slate-700 mb-2">Severity</label>
							<select
								value={formData.severity}
								onChange={(event) => updateField('severity', event.target.value as Severity)}
								className="w-full border border-slate-300 rounded-lg px-3 py-2"
							>
								{(['low', 'medium', 'high'] as Severity[]).map((option) => (
									<option key={option} value={option}>
										{option}
									</option>
								))}
							</select>
						</div>

						<div className="min-w-0">
							<label className="block text-sm font-semibold text-slate-700 mb-2">Delay Hours</label>
							<input
								type="number"
								min={0}
								value={formData.delay_hours}
								onChange={(event) => updateField('delay_hours', Number(event.target.value))}
								className="w-full border border-slate-300 rounded-lg px-3 py-2"
							/>
						</div>

						<div className="min-w-0">
							<label className="block text-sm font-semibold text-slate-700 mb-2">Tier</label>
							<select
								value={formData.tier}
								onChange={(event) => updateField('tier', event.target.value as Tier)}
								className="w-full border border-slate-300 rounded-lg px-3 py-2"
							>
								{(['Bronze', 'Silver', 'Gold', 'Platinum'] as Tier[]).map((option) => (
									<option key={option} value={option}>
										{option}
									</option>
								))}
							</select>
						</div>

						<div className="min-w-0">
							<label className="block text-sm font-semibold text-slate-700 mb-2">LTV Score</label>
							<input
								type="number"
								min={0}
								value={formData.ltv_score}
								onChange={(event) => updateField('ltv_score', Number(event.target.value))}
								className="w-full border border-slate-300 rounded-lg px-3 py-2"
							/>
						</div>

						<div className="min-w-0">
							<label className="block text-sm font-semibold text-slate-700 mb-2">Tenure (Months)</label>
							<input
								type="number"
								min={1}
								value={formData.tenure_months}
								onChange={(event) => updateField('tenure_months', Number(event.target.value))}
								className="w-full border border-slate-300 rounded-lg px-3 py-2"
							/>
						</div>

					</div>

				<div className="grid grid-cols-1 md:grid-cols-2 gap-6">
					<div className="min-w-0">
						<label className="block text-sm font-semibold text-slate-700 mb-2">Communication Preference</label>
						<div className="flex gap-3 flex-wrap">
								{communicationOptions.map((option) => (
									<button
										key={option}
									type="button"
										onClick={() => updateField('communication_preference', option)}
										className={`px-4 py-2 rounded-lg font-medium text-sm transition-colors ${
											formData.communication_preference === option
												? 'bg-[#008FD3] text-white'
												: 'bg-slate-200 text-slate-700 hover:bg-slate-300'
										}`}
									>
										{option.charAt(0).toUpperCase() + option.slice(1)}
									</button>
								))}
							</div>
						</div>

					{formData.communication_preference === 'phone' && (
						<div className="min-w-0">
							<label className="block text-sm font-semibold text-slate-700 mb-2">Phone Number</label>
							<input
								type="tel"
								placeholder="+917418838282"
								value={formData.phone_number || '+917418838282'}
								onChange={(event) => updateField('phone_number', event.target.value)}
								className="w-full border border-slate-300 rounded-lg px-3 py-2"
							/>
							<p className="text-xs text-slate-500 mt-1">E.164 format (e.g., +919876543210)</p>
						</div>
					)}

					{formData.communication_preference === 'email' && (
						<>
							<div className="min-w-0">
								<label className="block text-sm font-semibold text-slate-700 mb-2">Customer Name</label>
								<input
									type="text"
									value={formData.customer_name || ''}
									onChange={(event) => updateField('customer_name', event.target.value)}
									className="w-full border border-slate-300 rounded-lg px-3 py-2"
								/>
							</div>
							<div className="min-w-0">
								<label className="block text-sm font-semibold text-slate-700 mb-2">Customer Email</label>
								<input
									type="email"
									value={formData.customer_email || ''}
									onChange={(event) => updateField('customer_email', event.target.value)}
									className="w-full border border-slate-300 rounded-lg px-3 py-2"
								/>
							</div>
							<div className="min-w-0">
								<label className="block text-sm font-semibold text-slate-700 mb-2">Order ID</label>
								<input
									type="text"
									value={formData.order_id || ''}
									onChange={(event) => updateField('order_id', event.target.value)}
									className="w-full border border-slate-300 rounded-lg px-3 py-2"
								/>
							</div>
						</>
					)}

					<div className="min-w-0">
						<label className="block text-sm font-semibold text-slate-700 mb-2">Past Issues</label>
							<input
								type="number"
								min={0}
								value={formData.past_issues}
								onChange={(event) => updateField('past_issues', Number(event.target.value))}
								className="w-full border border-slate-300 rounded-lg px-3 py-2"
							/>
						</div>
					</div>

					{error && <p className="text-sm text-red-600">{error}</p>}
					{success && <p className="text-sm text-emerald-600">{success}</p>}

					<div className="pt-2">
						<button
							type="submit"
							disabled={submitting || loadingTemplates}
							className="px-5 py-2.5 bg-[#008FD3] hover:bg-sky-700 disabled:opacity-60 text-white rounded-lg font-medium transition-colors"
						>
							{submitting ? 'Processing...' : 'Process Scenario'}
						</button>
					</div>
				</form>
			</div>
		</main>
	);
};

export default ScenarioInput;
