export async function api(path, method = 'GET', data) {
    const response = await fetch('/api' + path, {
        method,
        ...(data === undefined ? {} : {
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        })
    });
    const result = await response.json();
    if (!response.ok) throw Object.assign(new Error(result.message || 'No se pudo completar la solicitud.'), { status: response.status });
    return result;
}
