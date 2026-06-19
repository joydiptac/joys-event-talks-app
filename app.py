from flask import Flask, jsonify, render_template
import xml.etree.ElementTree as ET
import urllib.request
import urllib.error
import re
import os

app = Flask(__name__)

def clean_html_tags(html_str):
    # Strip HTML tags but preserve some spacing
    text = re.sub(r'<[^>]+>', ' ', html_str)
    # Replace multiple spaces/newlines with a single space
    text = re.sub(r'\s+', ' ', text).strip()
    return text

def parse_content_html(html_str):
    if not html_str:
        return []
    
    # Split by h3 tags (types of updates like Feature, Issue, Announcement, Change, Breaking)
    parts = re.split(r'<h3>(.*?)</h3>', html_str)
    
    updates = []
    # parts[0] is content before the first h3 (usually empty or whitespace)
    # The split returns: [initial_text, h3_text_1, block_text_1, h3_text_2, block_text_2, ...]
    for i in range(1, len(parts), 2):
        if i + 1 < len(parts):
            update_type = parts[i].strip()
            block_html = parts[i+1].strip()
            
            # Extract plain text for X/Twitter sharing (limit length, clean HTML)
            plain_text = clean_html_tags(block_html)
            
            updates.append({
                'type': update_type,
                'html': block_html,
                'text': plain_text
            })
            
    # Fallback if no h3 was found (shouldn't happen in standard GCP feeds, but just in case)
    if not updates and html_str.strip():
        updates.append({
            'type': 'Update',
            'html': html_str,
            'text': clean_html_tags(html_str)
        })
        
    return updates

def fetch_and_parse_feed():
    url = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
    req = urllib.request.Request(
        url, 
        headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AntigravityFeedReader/1.0'}
    )
    
    try:
        with urllib.request.urlopen(req, timeout=15) as response:
            xml_data = response.read()
    except urllib.error.URLError as e:
        raise Exception(f"Failed to connect to feed: {e.reason}")
    except Exception as e:
        raise Exception(f"Error downloading feed: {str(e)}")
        
    try:
        root = ET.fromstring(xml_data)
    except ET.ParseError as e:
        raise Exception(f"Failed to parse feed XML: {str(e)}")
        
    namespaces = {'atom': 'http://www.w3.org/2005/Atom'}
    
    entries = []
    for entry in root.findall('atom:entry', namespaces):
        title_elem = entry.find('atom:title', namespaces)
        title = title_elem.text if title_elem is not None else 'Unknown Date'
        
        updated_elem = entry.find('atom:updated', namespaces)
        updated = updated_elem.text if updated_elem is not None else ''
        
        # Link extraction
        link = ''
        link_elem = entry.find('atom:link[@rel="alternate"]', namespaces)
        if link_elem is None:
            link_elem = entry.find('atom:link', namespaces)
        if link_elem is not None:
            link = link_elem.attrib.get('href', '')
            
        content_elem = entry.find('atom:content', namespaces)
        content_html = content_elem.text if content_elem is not None else ''
        
        updates = parse_content_html(content_html)
        
        entries.append({
            'date': title,
            'updated': updated,
            'link': link,
            'updates': updates
        })
        
    return entries

@app.route('/')
def home():
    return render_template('index.html')

@app.route('/api/release-notes')
def get_release_notes():
    try:
        entries = fetch_and_parse_feed()
        return jsonify({
            'status': 'success',
            'count': len(entries),
            'data': entries
        })
    except Exception as e:
        return jsonify({
            'status': 'error',
            'message': str(e)
        }), 500

if __name__ == '__main__':
    app.run(debug=True, port=5000)
