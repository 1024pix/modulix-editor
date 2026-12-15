/**
 * Render enum selects with <optgroup> when the schema provides `options.enum_groups`:
 *
 *   {
 *     "type": "string",
 *     "enum": ["a1", "a2", "b1"],
 *     "options": { "enum_groups": { "Groupe A": ["a1", "a2"], "Groupe B": ["b1"] } }
 *   }
 *
 * json-editor only builds a flat list of <option>. Moving those options into
 * <optgroup> keeps their `value`, so json-editor's own value handling
 * (setValue / onInputChange use `input.value`) keeps working untouched.
 */
export function applyJsonEditorOptgroupPatch() {
  const SelectEditor = window.JSONEditor?.defaults?.editors?.select;
  if (!SelectEditor) {
    console.warn(
      'json-editor optgroup patch not applied: JSONEditor.defaults.editors.select not found.',
    );
    return;
  }

  const originalBuild = SelectEditor.prototype.build;
  SelectEditor.prototype.build = function (...args) {
    originalBuild.apply(this, args);

    const enumGroups = this.schema?.options?.enum_groups;
    if (enumGroups && this.input) {
      groupSelectOptions(this.input, enumGroups);
    }
  };
}

export function groupSelectOptions(select, enumGroups) {
  const selectedValue = select.value;
  const options = [...select.querySelectorAll(':scope > option')];
  const optionsByValue = new Map(options.map((option) => [option.value, option]));
  const groupedOptions = new Set();

  const optgroups = Object.entries(enumGroups).map(([label, values]) => {
    const optgroup = document.createElement('optgroup');
    optgroup.label = label;
    for (const value of values) {
      const option = optionsByValue.get(`${value}`);
      if (option && !groupedOptions.has(option)) {
        optgroup.appendChild(option);
        groupedOptions.add(option);
      }
    }
    return optgroup;
  });

  // Placeholder option first, then groups, then values belonging to no group
  for (const optgroup of optgroups) {
    if (optgroup.children.length > 0) select.appendChild(optgroup);
  }
  for (const option of options) {
    if (!groupedOptions.has(option) && option.value !== '_placeholder_') {
      select.appendChild(option);
    }
  }

  select.value = selectedValue;
}
