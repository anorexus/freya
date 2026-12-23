"""Builds Freya.shortcut for the code.gs webhook. Run: python ios-shortcut/build.py
The file must then be signed on a Mac: shortcuts sign --mode anyone --input Freya.shortcut --output FreyaSigned.shortcut
The webhook URL and secret are asked at import, so neither is stored here."""
import pathlib
import plistlib
import uuid

actions = []


def add(name, **params):
    ref = str(uuid.uuid4()).upper()
    actions.append({"WFWorkflowActionIdentifier": f"is.workflow.actions.{name}", "WFWorkflowActionParameters": {"UUID": ref, **params}})
    return {"Type": "ActionOutput", "OutputUUID": ref, "OutputName": name}


def var(name):
    return {"Type": "Variable", "VariableName": name}


def attach(value):
    return {"Value": value, "WFSerializationType": "WFTextTokenAttachment"}


def text(*parts):
    """Plain strings and variables joined into one Shortcuts text field."""
    out, ranges = "", {}
    for part in parts:
        if isinstance(part, str):
            out += part
        else:
            ranges[f"{{{len(out)}, 1}}"] = part
            out += "\ufffc"
    return {"Value": {"string": out, "attachmentsByRange": ranges}, "WFSerializationType": "WFTextTokenString"}


def get(source, key):
    return add("getvalueforkey", WFInput=attach(source), WFGetDictionaryValueType="Value", WFDictionaryKey=key if isinstance(key, str) else text(key))


def choose(source, prompt):
    return add("choosefromlist", WFInput=attach(source), WFChooseFromListActionPrompt=prompt)


def set_var(name, source):
    add("setvariable", WFVariableName=name, WFInput=attach(source))


def post(**fields):
    items = [{"WFItemType": 0, "WFKey": text(key), "WFValue": text(value)} for key, value in fields.items()]
    return add(
        "downloadurl", WFURL=text(url), WFHTTPMethod="POST", WFHTTPBodyType="JSON",
        WFJSONValues={"Value": {"WFDictionaryFieldValueItems": items}, "WFSerializationType": "WFDictionaryFieldValue"},
    )


def branch(group, mode, source=None, condition=None, value=None):
    params = {"GroupingIdentifier": group, "WFControlFlowMode": mode}
    if source:
        params |= {"WFInput": {"Type": "Variable", "Variable": attach(source)}, "WFCondition": condition}
    if value:
        params["WFConditionalActionString"] = value
    add("conditional", **params)


IS, BEGINS_WITH, CONTAINS, HAS_VALUE = 4, 8, 99, 100
CONFIRM = "✅ Confirm"
SAVE_ANYWAY = "Save anyway"

def when(source, condition, value):
    """If only offers a text comparison for input it knows is text, so the source goes through a Text action."""
    group = str(uuid.uuid4()).upper()
    branch(group, 0, add("gettext", WFTextActionText=text(source)), condition, value)
    return group


def dictionary(reply):
    return add("detect.dictionary", WFInput=attach(reply))


def show_failure(reply, prefix):
    """The webhook's own message, or the raw reply when Google answered with something else, such as a sign-in page."""
    group = when(reply, CONTAINS, '"message"')
    add("showresult", Text=text(prefix, get(dictionary(reply), "message")))
    branch(group, 1)
    add("showresult", Text=text(prefix, "unexpected reply. ", reply))
    branch(group, 2)


url = add("gettext", WFTextActionText="")
secret = add("gettext", WFTextActionText="")

# Shared image, or a screenshot of the app on screen when run from Back Tap or the Action button.
group = str(uuid.uuid4()).upper()
shared = {"Type": "ExtensionInput"}
branch(group, 0, shared, HAS_VALUE)
set_var("Image", shared)
branch(group, 1)
set_var("Image", add("takescreenshot"))
branch(group, 2)

ocr = add("extracttextfromimage", WFImage=attach(var("Image")))
now = {"Type": "CurrentDate", "Aggrandizements": [{"Type": "WFDateFormatVariableAggrandizement", "WFDateFormatStyle": "Custom", "WFDateFormat": "yyyy-MM-dd HH:mm"}]}
# Replies are read as text first: an unreadable one would otherwise become an empty dictionary and blank lines.
reply = add("gettext", WFTextActionText=text(post(secret=secret, action="parse", ocr_text=ocr, fallback_date=now)))
group = when(reply, CONTAINS, "parsed_json")
branch(group, 1)
show_failure(reply, "Freya: ")
add("exit")
branch(group, 2)
parsed = dictionary(reply)

parsed_json = get(parsed, "parsed_json")
for variable, key in {
    "Amount": "amount_display", "Date": "date", "Type": "type", "Name": "item_name", "Category": "category",
    "Wallet": "wallet_id", "From": "origin_wallet", "To": "destination_wallet",
}.items():
    set_var(variable, get(parsed, key))
set_var("Beneficiary", add("gettext", WFTextActionText="None"))


def label(name):
    return f"✏️ {name}: "


def lines(*names):
    parts = []
    for item in names:
        parts += [label(item), var(item), "\n"]
    return add("gettext", WFTextActionText=text(*parts, CONFIRM))


def ask(variable, prompt):
    set_var(variable, add("ask", WFAskActionPrompt=prompt, WFInputType="Text", WFAskActionDefaultAnswer=text(var(variable))))


def save(**extra):
    set_var("Reply", add("gettext", WFTextActionText=text(post(
        secret=secret, parsed_json=parsed_json, amount=var("Amount"), date=var("Date"), type=var("Type"),
        item_name=var("Name"), category=var("Category"), wallet_id=var("Wallet"), beneficiary=var("Beneficiary"),
        origin_wallet=var("From"), destination_wallet=var("To"), **extra,
    ))))


def on_tap(name):
    return when(picked, BEGINS_WITH, label(name).strip())


# The review list comes back after every edit, until it saves or the user cancels.
loop = str(uuid.uuid4()).upper()
add("repeat.count", GroupingIdentifier=loop, WFControlFlowMode=0, WFRepeatCount=30)

group = when(var("Type"), IS, "TRANSFER")
set_var("Lines", lines("Amount", "Date", "Type", "From", "To"))
branch(group, 1)
set_var("Lines", lines("Amount", "Date", "Type", "Name", "Category", "Wallet", "Beneficiary"))
branch(group, 2)
picked = choose(add("text.split", text=attach(var("Lines")), WFTextSeparator="New Lines"), "Is this right?")

group = when(picked, IS, CONFIRM)
save()
duplicate = when(var("Reply"), CONTAINS, '"status":"duplicate"')
options = add("text.split", text=attach(add("gettext", WFTextActionText=f"{SAVE_ANYWAY}\nDon't save")), WFTextSeparator="New Lines")
answer = when(choose(options, text(get(dictionary(var("Reply")), "message"))), IS, SAVE_ANYWAY)
save(force="yes")
branch(answer, 1)
add("exit")
branch(answer, 2)
branch(duplicate, 2)
# Only a saved entry has a summary. After anything else the list comes back.
saved = when(var("Reply"), CONTAINS, '"summary"')
add("showresult", Text=text("Saved: ", get(dictionary(var("Reply")), "summary")))
add("exit")
branch(saved, 2)
show_failure(var("Reply"), "Not saved: ")
branch(group, 2)

for name, prompt in {"Amount": "Amount?", "Date": "Date and time? Write it as 2026-12-31 18:30", "Name": "Name?"}.items():
    group = on_tap(name)
    ask(name, prompt)
    branch(group, 2)

group = on_tap("Type")
set_var("Type", choose(get(parsed, "type_options"), "Type?"))
# Income and expense have different categories, so a new type needs a new one.
transfer = when(var("Type"), IS, "TRANSFER")
branch(transfer, 1)
set_var("Category", choose(get(get(parsed, "category_options_by_type"), var("Type")), "Category?"))
branch(transfer, 2)
branch(group, 2)

group = on_tap("Category")
set_var("Category", choose(get(get(parsed, "category_options_by_type"), var("Type")), "Category?"))
branch(group, 2)

for name, options in {"Wallet": "wallet_options", "From": "origin_options", "To": "destination_options"}.items():
    group = on_tap(name)
    set_var(name, choose(get(parsed, options), f"{name}?"))
    branch(group, 2)

group = on_tap("Beneficiary")
people = add("gettext", WFTextActionText=text("None\n", get(parsed, "beneficiary_options")))
set_var("Beneficiary", choose(add("text.split", text=attach(people), WFTextSeparator="New Lines"), "Beneficiary?"))
branch(group, 2)

add("repeat.count", GroupingIdentifier=loop, WFControlFlowMode=2)
add("showresult", Text="Not saved: too many changes. Run it again.")

workflow = {
    "WFWorkflowActions": actions,
    "WFWorkflowClientVersion": "2302.0.4",
    "WFWorkflowMinimumClientVersion": 900,
    "WFWorkflowMinimumClientVersionString": "900",
    "WFWorkflowIcon": {"WFWorkflowIconStartColor": 431817727, "WFWorkflowIconGlyphNumber": 59511},
    "WFWorkflowInputContentItemClasses": ["WFImageContentItem"],
    "WFWorkflowOutputContentItemClasses": [],
    "WFWorkflowTypes": ["ActionExtension"],
    "WFWorkflowHasShortcutInputVariables": True,
    "WFWorkflowImportQuestions": [
        {"ActionIndex": 0, "Category": "Parameter", "ParameterKey": "WFTextActionText", "DefaultValue": "", "Text": "Apps Script web app URL (ends in /exec)"},
        {"ActionIndex": 1, "Category": "Parameter", "ParameterKey": "WFTextActionText", "DefaultValue": "", "Text": "Secret token (SECRET_TOKEN in code.gs)"},
    ],
}
pathlib.Path(__file__).with_name("Freya.shortcut").write_bytes(plistlib.dumps(workflow, fmt=plistlib.FMT_BINARY))
