def file_url(request, field_file):
    """URL absoluta de un archivo subido, o None si no hay archivo."""
    if not field_file:
        return None
    url = field_file.url
    return request.build_absolute_uri(url) if request else url
