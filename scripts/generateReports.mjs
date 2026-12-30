#! /usr/local/bin/node

import fs from 'fs';

import { getHomebridge2Status } from '../vue-data-analyzer/src/homebridge2Status.js';

function getWeeklyNpmDownloads(plugin) {
  return Number.isInteger(plugin.npmDownloads) ? plugin.npmDownloads : plugin.downloads;
}

// Function to generate a markdown report based on latest release date
function generateReleaseDateReport(data) {
  const currentDate = new Date();
  const twelveMonthsAgo = new Date(currentDate);
  twelveMonthsAgo.setMonth(twelveMonthsAgo.getMonth() - 12);

  let hb2ReadyCount = 0;
  let hb2NotReadyCount = 0;

  // Filter plugins based on the conditions: in the program, latestRelease within 12 months, and Homebridge 2 Ready
  const filteredPlugins = data.filter(plugin => {
    const releaseDate = new Date(plugin.latestRelease);
    const hb2Status = getHomebridge2Status(plugin); // Get Homebridge 2 readiness status

    if (!plugin.inProgram || releaseDate < twelveMonthsAgo) {
      return false;
    }

    // Count plugins based on readiness status
    if (hb2Status === 'Supported') {
      hb2ReadyCount++;
    } else if (hb2Status === 'Not ready') {
      hb2NotReadyCount++;
    }

    // Only return plugins that are Homebridge 2 ready
    return releaseDate >= twelveMonthsAgo && hb2Status === 'Not ready';
  });

  // Sort the filtered plugins by name
  filteredPlugins.sort((a, b) => a.name.localeCompare(b.name));

  // Create the markdown content for release date report
  let markdownContent = `# Plugin Summary Report (Based on Latest Release) - ${currentDate.toDateString()}\n\n`;
  markdownContent += `**Filters Applied:**\n- In the Certified by Homebridge program: true\n- Latest Release within 12 months: ${twelveMonthsAgo.toDateString()} - ${currentDate.toDateString()}\n- Homebridge 2 Ready: Not ready\n\n`;
  markdownContent += `**Total Plugins Homebridge 2 Ready:** ${hb2ReadyCount}<br>\n`;
  markdownContent += `**Total Plugins Not Homebridge 2 Ready:** ${hb2NotReadyCount}\n\n`;
  markdownContent += '| Name | Owner | Latest Release | npm Downloads (Last Week) | Certified | Homebridge 2 Status |\n';
  markdownContent += '| ---- | ----- | -------------- | --------- | -------- | ------------------- |\n';

  // Add the sorted and filtered plugin data to the table
  filteredPlugins.forEach(plugin => {
    const hb2Status = getHomebridge2Status(plugin); // Recompute status to show in the table
    markdownContent += `| ${plugin.name} | ${plugin.owner} | ${plugin.latestRelease} | ${getWeeklyNpmDownloads(plugin)} | ${plugin.certified} | ${hb2Status} |\n`;
  });

  // Save the markdown content to a file
  fs.writeFileSync('../plugin_summary_release_report.md', markdownContent, 'utf8');
  console.log('Release report saved as plugin_summary_release_report.md');
}

// Function to generate a markdown report based on downloads
function generateDownloadsReport(data) {
  const currentDate = new Date();

  let hb2ReadyCount = 0;
  let hb2NotReadyCount = 0;

  // Filter plugins based on the conditions: in the program, more than 20 downloads, and Homebridge 2 Ready
  const filteredPlugins = data.filter(plugin => {
    const hb2Status = getHomebridge2Status(plugin); // Get Homebridge 2 readiness status

    if (!plugin.inProgram || getWeeklyNpmDownloads(plugin) <= 20) {
      return false;
    }

    // Count plugins based on readiness status
    if (hb2Status === 'Supported') {
      hb2ReadyCount++;
    } else if (hb2Status === 'Not ready') {
      hb2NotReadyCount++;
    }

    // Only return plugins that have more than 20 downloads and are Homebridge 2 ready
    return getWeeklyNpmDownloads(plugin) > 20 && hb2Status === 'Not ready';
  });

  // Sort the filtered plugins by name
  filteredPlugins.sort((a, b) => a.name.localeCompare(b.name));

  // Create the markdown content for downloads report
  let markdownContent = `# Plugin Summary Report (Based on npm Downloads Last Week) - ${currentDate.toDateString()}\n\n`;
markdownContent += `**Filters Applied:**\n- In the Certified by Homebridge program: true\n- npm Downloads (Last Week) > 20\n- Homebridge 2 Ready: Not ready\n\n`;
  markdownContent += `**Total Plugins Homebridge 2 Ready:** ${hb2ReadyCount}<br>\n`;
  markdownContent += `**Total Plugins Not Homebridge 2 Ready:** ${hb2NotReadyCount}\n\n`;
  markdownContent += '| Name | Owner | Latest Release | npm Downloads (Last Week) | Certified | Homebridge 2 Status |\n';
  markdownContent += '| ---- | ----- | -------------- | --------- | -------- | ------------------- |\n';

  // Add the sorted and filtered plugin data to the table
  filteredPlugins.forEach(plugin => {
    const hb2Status = getHomebridge2Status(plugin); // Recompute status to show in the table
    markdownContent += `| ${plugin.name} | ${plugin.owner} | ${plugin.latestRelease} | ${getWeeklyNpmDownloads(plugin)} | ${plugin.certified} | ${hb2Status} |\n`;
  });

  // Save the markdown content to a file
  fs.writeFileSync('../plugin_summary_downloads_report.md', markdownContent, 'utf8');
  console.log('Downloads report saved as plugin_summary_downloads_report.md');
}

// Keep a pipe in a value from splitting its markdown table cell
function escapeCell(value) {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
}

function getNpmLink(plugin) {
  return `[${plugin.name}](https://www.npmjs.com/package/${plugin.name})`;
}

// Function to generate a markdown list of every verified plugin
function generateVerifiedReport(data) {
  const currentDate = new Date();

  const verifiedPlugins = data.filter(plugin => plugin.verified);
  verifiedPlugins.sort((a, b) => a.name.localeCompare(b.name));
  const hb2ReadyCount = verifiedPlugins.filter(plugin => getHomebridge2Status(plugin) === 'Supported').length;

  // Create the markdown content for verified report
  let markdownContent = `# Verified Plugins - ${currentDate.toDateString()}\n\n`;
  markdownContent += `**Total Verified Plugins:** ${verifiedPlugins.length}<br>\n`;
  markdownContent += `**Homebridge 2 Ready:** ${hb2ReadyCount}\n\n`;
  markdownContent += '| Name | Description | Owner | Latest Release | npm Downloads (Last Week) | Homebridge 2 Status |\n';
  markdownContent += '| ---- | ----------- | ----- | -------------- | --------- | ------------------- |\n';

  verifiedPlugins.forEach(plugin => {
    markdownContent += `| ${getNpmLink(plugin)} | ${escapeCell(plugin.description)} | ${escapeCell(plugin.owner)} | ${plugin.latestRelease} | ${getWeeklyNpmDownloads(plugin)} | ${getHomebridge2Status(plugin)} |\n`;
  });

  // Save the markdown content to a file
  fs.writeFileSync('../plugin_summary_verified_report.md', markdownContent, 'utf8');
  console.log('Verified report saved as plugin_summary_verified_report.md');
}

// Function to generate a markdown list of every plugin in the Certified by Homebridge program
function generateProgramReport(data) {
  const currentDate = new Date();

  const programPlugins = data.filter(plugin => plugin.inProgram);
  programPlugins.sort((a, b) => a.name.localeCompare(b.name));
  const certifiedCount = programPlugins.filter(plugin => plugin.certified).length;
  const hb2ReadyCount = programPlugins.filter(plugin => getHomebridge2Status(plugin) === 'Supported').length;

  // Create the markdown content for program report
  let markdownContent = `# Plugins in the Certified by Homebridge Program - ${currentDate.toDateString()}\n\n`;
  markdownContent += `**Total Plugins in the Program:** ${programPlugins.length}<br>\n`;
  markdownContent += `**Certified:** ${certifiedCount}<br>\n`;
  markdownContent += `**Homebridge 2 Ready:** ${hb2ReadyCount}\n\n`;
  markdownContent += '| Name | Description | Owner | Latest Release | npm Downloads (Last Week) | Certified | Homebridge 2 Status |\n';
  markdownContent += '| ---- | ----------- | ----- | -------------- | --------- | --------- | ------------------- |\n';

  programPlugins.forEach(plugin => {
    markdownContent += `| ${getNpmLink(plugin)} | ${escapeCell(plugin.description)} | ${escapeCell(plugin.owner)} | ${plugin.latestRelease} | ${getWeeklyNpmDownloads(plugin)} | ${plugin.certified} | ${getHomebridge2Status(plugin)} |\n`;
  });

  // Save the markdown content to a file
  fs.writeFileSync('../plugin_summary_program_report.md', markdownContent, 'utf8');
  console.log('Program report saved as plugin_summary_program_report.md');
}

// Read data from the JSON file
const rawData = fs.readFileSync('../homebridge_plugins.json', 'utf8');
const dataSource = JSON.parse(rawData);

// Generate all reports
generateReleaseDateReport(dataSource);
generateDownloadsReport(dataSource);
generateVerifiedReport(dataSource);
generateProgramReport(dataSource);
