"""Generates storefront.data-component.json in the shape of Meta4 data components (see sales_channel_schema.json)."""
import json
import os
import sys

NS = "ai.festcloud.model.tenant.fest.storefront.storefront"
COMPONENT = "storefront"
SCHEMA = "storefront"
UUID_RE = "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$"
SALES_CHANNEL = "ai.festcloud.model.tenant.fest.oms.sales_channel_setup.SalesChannel"
# Namespaces of the MDM components are inferred from their GraphQL roots (mdm_legal_entity_v1_legal_entities, mdm_workgroup_v1_workgroups); confirm against the live component definitions.
LEGAL_ENTITY = "ai.festcloud.model.tenant.fest.mdm.legal_entity.LegalEntity"
WORKGROUP = "ai.festcloud.model.tenant.fest.mdm.workgroup.Workgroup"

TS = {"type": "string", "logicalType": "timestamp"}
# Meta4 examples show no jsonb column in Avro form; the platform confirmed this form maps to jsonb.
JSONB = {"type": "string", "logicalType": "json"}
MAP = {"type": "map", "values": "string"}
ARR = {"type": "array", "items": "string"}


def opt(t, nullable):
    return ["null", t] if nullable else t


def base(name, typ, desc, attr):
    return {
        "name": name,
        "type": typ,
        "meta.description": desc,
        "meta.eda.enabled": True,
        "meta.eda.attribute": attr,
    }


def col(name, typ, desc, nullable=False, attr=False, dictionary=None, index=False, unique=False, regex=None, not_empty=False):
    f = base(name, opt(typ, nullable), desc, attr)
    if regex:
        f["meta.validation.pattern.regex"] = regex
    if not_empty:
        f["meta.validation.notEmpty.enabled"] = True
    if unique:
        f["meta.validation.uniqueValue.enabled"] = True
    f["meta.persistence.application.db.enabled"] = True
    if dictionary:
        f["meta.persistence.application.db.validation.value"] = dictionary
    if index:
        f["meta.persistence.application.db.index.enabled"] = True
    return f


def fk(name, target, desc, nullable=False, db_name=None, unique=False, index=True):
    fq = target if "." in target else f"{NS}.{target}"
    db = db_name or f"{name}_fcp_id"
    f = base(name, opt(fq, nullable), desc, True)
    if unique:
        f["meta.validation.uniqueValue.enabled"] = True
    f["meta.eda.eventstore.name"] = db
    f["meta.persistence.application.db.name"] = db
    f["meta.persistence.application.db.enabled"] = True
    f["meta.persistence.relationship.join.field"] = "fcp_id"
    f["meta.persistence.application.db.graphql.name"] = db
    if index:
        f["meta.persistence.application.db.index.enabled"] = True
    f["meta.persistence.relationship.cardinality.type"] = "ManyToOne"
    return f


def external(dict_key, example):
    f = base("external", opt(MAP, True), f"External service identifiers (e.g., {example}).", False)
    f["meta.persistence.application.db.enabled"] = True
    f["meta.persistence.application.db.validation.key"] = dict_key
    return f


def pk(entity):
    return {
        "name": "fcp_id",
        "type": "string",
        "meta.description": f"Canonical identifier for the {entity} record.",
        "meta.eda.enabled": True,
        "meta.eda.attribute": False,
        "meta.persistence.pk": True,
        "meta.validation.pattern.regex": UUID_RE,
        "meta.validation.notEmpty.enabled": True,
        "meta.validation.uniqueValue.enabled": True,
        "meta.persistence.application.db.enabled": True,
        "meta.persistence.application.db.auto.insert": "uuid()",
    }


def deleted():
    return col("deleted", "boolean", "Flag indicating if the record is soft-deleted.", nullable=True)


def tail():
    def audit(name, typ, desc, key, fn):
        f = base(name, ["null", typ], desc, False)
        f["meta.persistence.application.db.enabled"] = True
        f[f"meta.persistence.application.db.auto.{key}"] = fn
        return f

    tenant = base("tenant_id", "int", "Identifier of the organizational tenant this record belongs to.", True)
    tenant["meta.persistence.application.db.enabled"] = True
    tenant["meta.persistence.application.db.auto.insert"] = "tenant_id()"
    tenant["meta.persistence.application.db.index.enabled"] = True
    return [
        tenant,
        audit("audit_created_at", TS, "Timestamp of when the record was created.", "insert", "now()"),
        audit("audit_created_by", "string", "Identifier of the user or process that created the record.", "insert", "principalfestcloudid()"),
        audit("audit_source", "string", "The source system that last created or modified the record.", "update", "applicationName()"),
        audit("audit_updated_at", TS, "Timestamp of when the record was last updated.", "update", "now()"),
        audit("audit_updated_by", "string", "Identifier of the user or process that last updated the record.", "update", "principalfestcloudid()"),
    ]


def record(name, db_name, desc, fields, soft_delete=True):
    meta = {
        "meta.description": desc,
        "meta.knl.enabled": True,
        "meta.data.component.name": COMPONENT,
        "meta.persistence.application.db.cdc": True,
        "meta.persistence.application.db.name": db_name,
        "meta.persistence.application.db.enabled": True,
        "meta.persistence.application.db.schema.name": SCHEMA,
        "meta.persistence.application.db.graphql.name": f"storefront_{db_name}",
    }
    all_fields = [pk(name)] + fields + ([deleted()] if soft_delete else []) + tail()
    return {
        "name": name,
        "type": "record",
        "meta_tags": meta,
        "source_schema": {"name": name, "type": "record", "fields": all_fields, "namespace": NS, **meta},
    }


R = []

R.append(record("Website", "websites",
    "A tenant website (an online shop or a simple site) served by the storefront runtime; a template is the same record with is_template under the platform tenant.",
    [
        col("name", "string", "Human-readable name of the website (1-100 characters).", not_empty=True),
        col("serve_type", "string", "How the website is served: DYNAMIC (website on the Next.js runtime) or STATIC (website without cart, edge cache).", attr=True, dictionary="storefront_serve_types"),
        col("tier", "string", "Deployment tier: SHARED or DEDICATED pool; a STATIC website is always SHARED. Changed only by a storefront_migration_tier provisioning.", attr=True, dictionary="storefront_tiers"),
        col("is_template", "boolean", "Indicates the website is a template; templates live under the platform tenant and are readable by every tenant.", attr=True, index=True),
        col("template_category", "string", "Template catalog category; null for a website that is not a template.", nullable=True, attr=True, dictionary="storefront_template_categories"),
        fk("template_website", "Website", "Reference to the template the website was cloned from; null for a website created empty or a template created from scratch.", nullable=True, db_name="template_website_fcp_id"),
        fk("sales_channel", SALES_CHANNEL, "Reference to the OMS sales channel (channel_type CMS) this website sells through; the product collection and price list come from its catalogs. Null for a website without commerce and for templates.", nullable=True, unique=True),
        fk("legal_entity", LEGAL_ENTITY, "Reference to the MDM legal entity the website belongs to and sells on behalf of; null only for a template. The sales channel seller must be this legal entity.", nullable=True),
        fk("workgroup", WORKGROUP, "Reference to the MDM workgroup that manages the website: its members edit and publish it, and OMS prices and catalogs are chosen by this workgroup; null only for a template.", nullable=True),
        col("locales", ARR, "Locales the website is published in (e.g., [\"uk\",\"en\"]).", attr=False),
        col("default_locale", "string", "Locale served when the request does not name one.", attr=True, dictionary="storefront_locales"),
        fk("current_publish_version", "PublishVersion", "Reference to the live publish version; null when the website was never published. A rollback only moves this pointer.", nullable=True),
        col("draft_changed_date", TS, "Timestamp of the last change to pages or theme; the draft differs from the live version when this is newer than the live version's creation.", nullable=True),
        col("is_active", "boolean", "Indicates whether the website is served publicly; false blocks the website without deleting it.", attr=True),
        col("settings", JSONB, "Website-level settings copied into every publish version (e.g., {\"seo\":{\"titleTemplate\":\"%s | Shop\"},\"analytics\":{\"gtmId\":\"GTM-XXXX\"},\"currency\":\"UAH\",\"contact\":{\"email\":\"hello@example.com\"},\"timeZone\":\"Europe/Kyiv\",\"maintenance\":{\"enabled\":false}}).", nullable=True),
        external("storefront_website_external", "{\"strapiSpaceId\":\"12\",\"dedicatedPoolId\":\"pool-a\"}"),
    ]))

R.append(record("WebsiteTheme", "website_themes",
    "Draft brand kit of a website (color groups, neutrals, fonts, logo, favicon); a publish copies it into the publish version, so the live theme changes only through publish or rollback.",
    [
        fk("website", "Website", "Reference to the website this theme belongs to; one theme per website.", unique=True),
        col("colors", JSONB, "Color groups and neutrals (e.g., {\"groups\":{\"primary\":{\"source\":\"#6F4E37\"},\"accent\":{\"source\":\"#16A34A\",\"lightness\":{\"soft\":92}}},\"neutrals\":{\"bg\":\"#FBF7F2\",\"surface\":\"#F3E9DC\",\"text\":\"#2B1D14\"}}); each group renders 11 steps as --color-<group>-<step>, neutrals as --color-bg, --color-surface, --color-text.", nullable=True),
        col("font_family", "string", "Body font family token (e.g., Inter).", nullable=True),
        col("heading_font_family", "string", "Heading font family token; falls back to font_family.", nullable=True),
        fk("logo_media_asset", "MediaAsset", "Reference to the logo image.", nullable=True, db_name="logo_media_asset_fcp_id", index=False),
        fk("favicon_media_asset", "MediaAsset", "Reference to the favicon image.", nullable=True, db_name="favicon_media_asset_fcp_id", index=False),
        col("tokens", MAP, "Other CSS custom properties keyed by full name (e.g., {\"--space-section\":\"64px\"}); sanitized before render.", nullable=True),
    ]))

R.append(record("Domain", "domains",
    "Hostname that resolves to a website: the platform subdomain or a tenant's custom domain with DNS verification and TLS.",
    [
        fk("website", "Website", "Reference to the website served on this hostname."),
        col("hostname", "string", "Normalized hostname (lower case, no port, no trailing dot); unique among records that are not deleted.", not_empty=True, index=True),
        col("subdomain", "string", "Label under the platform zone for a SUBDOMAIN record (e.g., shop-a); null for CUSTOM.", nullable=True),
        col("domain_type", "string", "Type of the hostname: SUBDOMAIN (platform zone) or CUSTOM (tenant-owned domain).", attr=True, dictionary="storefront_domain_types"),
        col("is_primary", "boolean", "Indicates the canonical hostname of the website; other hostnames redirect to it when redirect_to_primary is set.", attr=True),
        col("redirect_to_primary", "boolean", "Indicates requests to this hostname are redirected to the primary one (e.g., www).", nullable=True),
        col("verification_status", "string", "DNS ownership verification status (TXT/CNAME/A).", attr=True, dictionary="storefront_domain_verification_statuses"),
        col("verification_token", "string", "Value the tenant puts into the TXT record; null for SUBDOMAIN.", nullable=True),
        col("verified_date", TS, "Timestamp of the successful DNS verification.", nullable=True),
        col("tls_status", "string", "TLS certificate status for the hostname.", attr=True, dictionary="storefront_domain_tls_statuses"),
        col("tls_expiry_date", TS, "Expiry of the issued certificate.", nullable=True),
        external("storefront_domain_external", "{\"certificateId\":\"cert-123\",\"dnsRecordId\":\"rec-456\"}"),
    ]))

R.append(record("Page", "pages",
    "A page of a website in one locale; its content lives in page revisions, the newest revision is the draft.",
    [
        fk("website", "Website", "Reference to the website the page belongs to."),
        col("slug", "string", "Path of the page within the website (home for the root); unique per website and locale among records that are not deleted.", not_empty=True, index=True),
        col("locale", "string", "Locale of the page.", attr=True, dictionary="storefront_locales"),
        col("title", "string", "Draft title, mirrored from the page content's root.props.title on every save.", not_empty=True),
        col("is_home", "boolean", "Indicates the page served at the website root; cannot be deleted.", attr=True),
        col("locale_group_id", "string", "Identifier shared by the translations of one page across locales.", nullable=True, regex=UUID_RE, index=True),
        col("position", "int", "Position of the page in admin lists and navigation; null sorts by creation time.", nullable=True),
    ]))

R.append(record("PageRevision", "page_revisions",
    "Immutable content version of a page (Puck Data), following the Meta4 artifact pattern: revision number per page, version string once published, status and content.",
    [
        fk("page", "Page", "Reference to the page this revision belongs to."),
        fk("website", "Website", "Reference to the website of the page; denormalized for indexing, partitioning and row permissions."),
        col("revision", "int", "Sequential number of the revision within the page, from 1; unique per page."),
        col("version", "string", "Publish version (\"0.0.N\") in which this revision first went live; null while it was never published.", nullable=True),
        col("status", "string", "Artifact status as in Meta4: DRAFT (editable content not yet in any publish version), PROVISION (part of at least one publish version), IMPORTED (migrated from Strapi, not produced by the editor).", attr=True, dictionary="storefront_page_revision_statuses"),
        col("source", "string", "Who produced the content: EDITOR, AGENT_GENERATED, TEMPLATE (cloned), RESTORE (copy of an older revision), IMPORT.", attr=True, dictionary="storefront_page_revision_sources"),
        col("content", JSONB, "Puck Data document of the page ({root, content, zones}); validated against the block schema before insert."),
        col("content_bytes", "int", "UTF-8 size of content in bytes, checked against the page size limit."),
        fk("based_on_page_revision", "PageRevision", "Revision the content started from: the previous draft head for EDITOR and AGENT_GENERATED, the restored revision for RESTORE, the template's revision for TEMPLATE.", nullable=True, db_name="based_on_page_revision_fcp_id"),
        fk("website_provisioning_log", "WebsiteProvisioningLog", "Reference to the run that produced the revision (agent generation, restore, provisioning clone); null for a plain editor save.", nullable=True, index=False),
    ], soft_delete=False))

R.append(record("PublishVersion", "publish_versions",
    "Immutable snapshot of a website's pages and theme, following the Meta4 manifest pattern; the live one is Website.current_publish_version.",
    [
        fk("website", "Website", "Reference to the published website."),
        col("version", "string", "Display version \"0.0.N\" where N is revision.", not_empty=True),
        col("revision", "int", "Sequential number of the version within the website, from 1; a rollback reuses a version and takes no number."),
        col("status", "string", "Manifest status as in Meta4: DRAFT (pages still being attached), PROVISION (complete and provisioned, eligible to be current), IMPORTED (migrated from Strapi). Which version is live is Website.current_publish_version, not the status.", attr=True, dictionary="storefront_publish_version_statuses"),
        fk("based_on_publish_version", "PublishVersion", "Version that was live when this one was published; null for the first publish.", nullable=True, db_name="based_on_publish_version_fcp_id", index=False),
        col("theme", JSONB, "Snapshot of the website theme at publish time ({colors, fontFamily, headingFontFamily, tokens, logo:{fcpId,url}, favicon:{fcpId,url}})."),
        col("settings", JSONB, "Snapshot of Website.settings at publish time.", nullable=True),
    ], soft_delete=False))

R.append(record("PublishVersionPage", "publish_version_pages",
    "A page included in a publish version: the routing keys at publish time and the immutable revision served.",
    [
        fk("publish_version", "PublishVersion", "Reference to the publish version."),
        fk("page", "Page", "Reference to the page."),
        fk("page_revision", "PageRevision", "Reference to the revision served for this page in this version."),
        col("slug", "string", "Slug of the page at publish time; unique per version and locale.", not_empty=True, index=True),
        col("locale", "string", "Locale of the page at publish time.", attr=True, dictionary="storefront_locales"),
        col("is_home", "boolean", "Indicates the page served at the website root in this version.", attr=True),
    ], soft_delete=False))

R.append(record("WebsiteProvisioning", "website_provisionings",
    "Asynchronous job on a website (provisioning, tier migration, subdomain or domain change, static export, deprovisioning), following the Meta4 application provisioning pattern; each stage run and each retry is a provisioning log.",
    [
        fk("website", "Website", "Reference to the website; null until the WEBSITE stage of a provisioning creates it.", nullable=True),
        col("workflow_name", "string", "Workflow of the job, snake_case (e.g., storefront_provisioning, storefront_migration_tier, storefront_domain_subdomain, storefront_deprovisioning).", attr=True),
        col("state", "string", "Current stage of the job (WEBSITE, PAGES, DOMAIN, PUBLISH, ROUTING, DEPROVISION, HARD_DEPROVISION); a rolled-back provisioning moves to DEPROVISION.", attr=True, dictionary="storefront_provisioning_states"),
        col("status", "string", "Status of the current stage: IN_PROGRESS (queued or running), OK or FAILED.", attr=True, dictionary="storefront_provisioning_statuses", index=True),
        col("details", "string", "JSON string with the job request kept for retries and the last outcome (e.g., {\"input\":{\"name\":\"Shop\",\"subdomain\":\"shop-a\",\"templateWebsiteFcpId\":\"…\",\"tier\":\"SHARED\"},\"message\":\"Subdomain taken\"}).", nullable=True),
        col("start_date", TS, "Timestamp when the job was accepted.", nullable=True),
        col("end_date", TS, "Timestamp when the job last stopped with OK or FAILED.", nullable=True),
    ], soft_delete=False))

R.append(record("WebsiteProvisioningLog", "website_provisioning_logs",
    "One run in a website's journal: one stage of a job, a retry of it, or an instant operation (publish, rollback, convert, revision restore), following the Meta4 provisioning log pattern.",
    [
        fk("website_provisioning", "WebsiteProvisioning", "Reference to the job this run belongs to; null for an instant operation.", nullable=True),
        fk("website", "Website", "Reference to the website; null while a provisioning has not created it yet.", nullable=True),
        col("workflow_name", "string", "Workflow that ran, snake_case (e.g., storefront_provisioning_website, storefront_publish, storefront_rollback, storefront_revision_restore).", attr=True),
        col("state", "string", "Stage the run executed (WEBSITE, PAGES, DOMAIN, PUBLISH, ROUTING, DEPROVISION, HARD_DEPROVISION).", attr=True, dictionary="storefront_provisioning_states"),
        col("status", "string", "IN_PROGRESS (queued or running), OK or FAILED.", attr=True, dictionary="storefront_provisioning_statuses", index=True),
        col("attempt", "int", "Attempt number of this stage within the job, from 1; 1 for an instant operation."),
        fk("publish_version", "PublishVersion", "Version the run created (storefront_publish, storefront_provisioning_publish) or made current (storefront_rollback).", nullable=True, index=False),
        fk("based_on_publish_version", "PublishVersion", "Version that was live before the run changed it (storefront_publish, storefront_rollback).", nullable=True, db_name="based_on_publish_version_fcp_id", index=False),
        fk("page_revision", "PageRevision", "Revision the run created (storefront_revision_restore, storefront_revision_generate).", nullable=True, index=False),
        col("details", "string", "JSON string with run parameters (e.g., {\"tier\":{\"from\":\"SHARED\",\"to\":\"DEDICATED\"}}, {\"subdomain\":{\"from\":\"\",\"to\":\"shop-a\"}}, {\"hostname\":\"shop.example.com\"}).", nullable=True),
        col("start_date", TS, "Timestamp when the run started; null while it is queued.", nullable=True),
        col("end_date", TS, "Timestamp when the run finished.", nullable=True),
    ], soft_delete=False))

R.append(record("WebsiteProvisioningLogDetail", "website_provisioning_log_details",
    "A step of a run, following the Meta4 provisioning log detail pattern.",
    [
        fk("website_provisioning_log", "WebsiteProvisioningLog", "Reference to the run this step belongs to."),
        col("identifier", "string", "Step name, snake_case (e.g., create_website, clone_pages, assign_subdomain, publish).", attr=True, dictionary="storefront_step_identifiers"),
        col("position", "int", "Order of the step within the run, from 1."),
        col("status", "string", "IN_PROGRESS (queued or running), OK or FAILED.", attr=True, dictionary="storefront_provisioning_statuses"),
        col("content", "string", "JSON string with the step message or error (e.g., {\"message\":\"Subdomain shop-a is taken\"}).", nullable=True),
        col("start_date", TS, "Timestamp when the step started; kept from the original attempt when a retry copies a finished step.", nullable=True),
        col("end_date", TS, "Timestamp when the step finished.", nullable=True),
    ], soft_delete=False))

R.append(record("MediaAsset", "media_assets",
    "Uploaded image or file of a tenant, stored in GCS behind the CDN, with generated WebP/AVIF variants.",
    [
        fk("website", "Website", "Reference to the website the asset belongs to; null for the tenant-wide library.", nullable=True),
        col("folder", "string", "Folder path in the media library (e.g., banners/summer).", nullable=True),
        col("storage_key", "string", "Object key in the bucket; starts with the tenant id (e.g., 42/websites/<websiteFcpId>/<fcpId>/original.jpg).", not_empty=True, unique=True),
        col("original_filename", "string", "File name as uploaded.", nullable=True),
        col("mime_type", "string", "MIME type of the original (e.g., image/jpeg).", attr=True),
        col("size_bytes", "long", "Size of the original in bytes."),
        col("width", "int", "Width of the original in pixels; null for non-images.", nullable=True),
        col("height", "int", "Height of the original in pixels; null for non-images.", nullable=True),
        col("checksum", "string", "SHA-256 of the original, for deduplication.", nullable=True, index=True),
        col("status", "string", "UPLOADING, PROCESSING, READY or FAILED.", attr=True, dictionary="storefront_media_statuses"),
        col("variants", JSONB, "Generated variants (e.g., [{\"format\":\"webp\",\"width\":640,\"key\":\"…/640.webp\",\"bytes\":31000}]).", nullable=True),
        col("alt", MAP, "Alternative text keyed by locale (e.g., {\"uk\":\"Літня колекція\"}).", nullable=True),
        external("storefront_media_asset_external", "{\"strapiMediaId\":\"981\",\"gcsGeneration\":\"1733650000000000\"}"),
    ]))

R.append(record("PreviewLink", "preview_links",
    "Revocable link that shows a website's draft to people without a Meta4 session; only the token hash is stored.",
    [
        fk("website", "Website", "Reference to the previewed website."),
        fk("page", "Page", "Reference to the previewed page; null for a link to the whole website.", nullable=True, index=False),
        col("scope", "string", "PAGE (one page), WEBSITE (all draft pages) or BLOCKS (block catalog, platform only).", attr=True, dictionary="storefront_preview_scopes"),
        col("token_hash", "string", "SHA-256 of the link token.", not_empty=True, unique=True, index=True),
        col("label", "string", "Human note on who the link is for.", nullable=True),
        col("valid_from", TS, "Timestamp from which the link works; set to the creation time by the service."),
        col("valid_to", TS, "Timestamp after which the link stops working."),
        col("is_active", "boolean", "Indicates whether the link works; false means revoked, and audit_updated_at/by record when and by whom.", attr=True),
        col("last_used_date", TS, "Timestamp of the last successful open.", nullable=True),
    ], soft_delete=False))

R.append(record("Redirect", "redirects",
    "Optional. Redirect rule of a website, applied by the runtime before page lookup.",
    [
        fk("website", "Website", "Reference to the website."),
        col("from_path", "string", "Request path to match (e.g., /old-catalog); unique per website.", not_empty=True, index=True),
        col("to_path", "string", "Target path or absolute URL.", not_empty=True),
        col("status_code", "int", "HTTP status: 301, 302, 307 or 308."),
        col("is_active", "boolean", "Indicates whether the rule is applied.", attr=True),
    ]))

R.append(record("FormSubmission", "form_submissions",
    "Optional. Submission of a ContactForm block on a public website.",
    [
        fk("website", "Website", "Reference to the website."),
        fk("page", "Page", "Reference to the page with the form.", nullable=True, index=False),
        col("form_key", "string", "Puck block id of the form, stable across revisions.", attr=True),
        col("locale", "string", "Locale the form was submitted in.", attr=True, dictionary="storefront_locales"),
        col("content", JSONB, "Submitted field values (e.g., {\"name\":\"…\",\"email\":\"…\",\"message\":\"…\"}); personal data, never logged."),
        col("form_name", "string", "Readable name of the form (the block displayName at submit time), shown in the CMS to tell forms apart.", attr=True),
        col("metadata", JSONB, "Service data of the request: referrer, utm tags, user agent; personal data, never logged.", nullable=True),
        col("status", "string", "NEW, READ, ARCHIVED or SPAM.", attr=True, dictionary="storefront_form_submission_statuses"),
    ]))

out = os.path.join(os.path.dirname(os.path.abspath(sys.argv[0])), "storefront.data-component.json")
with open(out, "w", encoding="utf-8") as fh:
    json.dump(R, fh, ensure_ascii=False, indent=1)
    fh.write("\n")
print(out, len(R))
