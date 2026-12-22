// HubSpot CRM: upsert the contact, then attach a note with Hermi's summary and transcript.
// Needs a private app token (HUBSPOT_TOKEN) with crm.objects.contacts.read/write scopes.
// Notes are created through the CRM objects API on the same token.

const API = 'https://api.hubapi.com';
const NOTE_TO_CONTACT = 202; // HubSpot-defined association type: note -> contact

export class HubSpot {
  constructor(token, fetchImpl = fetch) {
    this.token = token;
    this.fetch = fetchImpl;
  }

  async call(method, path, body) {
    const r = await this.fetch(API + path, {
      method,
      headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await r.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = { raw: text }; }
    if (!r.ok) {
      const e = new Error(`HubSpot ${method} ${path} ${r.status}: ${json && json.message ? json.message : text.slice(0, 200)}`);
      e.status = r.status;
      throw e;
    }
    return json;
  }

  async findContactId(email) {
    const j = await this.call('POST', '/crm/v3/objects/contacts/search', {
      filterGroups: [{ filters: [{ propertyName: 'email', operator: 'EQ', value: email }] }],
      properties: ['email'],
      limit: 1,
    });
    return j && j.results && j.results[0] ? j.results[0].id : null;
  }

  // Create or update. `custom` holds portal-specific properties; if HubSpot rejects them
  // (for example a property was renamed), retry with the standard ones so the lead isn't lost.
  async upsertContact(standard, custom = {}) {
    const id = await this.findContactId(standard.email);
    const write = (props) => (id
      ? this.call('PATCH', `/crm/v3/objects/contacts/${id}`, { properties: props })
      : this.call('POST', '/crm/v3/objects/contacts', { properties: { ...props, hs_lead_status: 'NEW' } }));
    let res;
    try {
      res = await write({ ...standard, ...custom });
    } catch (e) {
      if (e.status !== 400 || !Object.keys(custom).length) throw e;
      console.warn('HubSpot rejected custom properties, retrying without them:', e.message);
      res = await write(standard);
    }
    return { id: res.id || id, created: !id };
  }

  async addNote(contactId, html, timestamp = new Date().toISOString()) {
    return this.call('POST', '/crm/v3/objects/notes', {
      properties: { hs_timestamp: timestamp, hs_note_body: html },
      associations: [{ to: { id: contactId }, types: [{ associationCategory: 'HUBSPOT_DEFINED', associationTypeId: NOTE_TO_CONTACT }] }],
    });
  }
}
